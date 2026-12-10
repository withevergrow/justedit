"""Exports GFPGAN 1.4 (the photo enhancer's face model) to ONNX, for `node scripts/fetch-models.js faces`.

    python scripts/models/export_gfpgan.py --weights GFPGANv1.4.pth --out assets/models/enhance/gfpgan-1.4.onnx

Weights: https://github.com/TencentARC/GFPGAN/releases/download/v1.3.0/GFPGANv1.4.pth
Licence: see the GFPGAN section of assets/vendor/LICENSES.md before shipping this anywhere else.

The network below is the "clean" GFPGAN architecture (no custom GPU ops), written out again here so that nothing has to be
installed beyond torch, onnx and numpy. Loading the official weights with strict=True is the check that it is the same
network. Input: `input` [1, 3, 512, 512], RGB, -1..1, one aligned face. Output: `output`, the same shape and range.

The weights are stored as 16-bit numbers and widened when the model starts, which halves the download (about 170 MB) and
does not change the picture: the export prints the largest difference, in 0..255 steps.
"""
import argparse
import math

import numpy as np
import onnx
import torch
from onnx import TensorProto, helper, numpy_helper
from torch import nn
from torch.nn import functional as F


class ModulatedConv2d(nn.Module):
    def __init__(self, cin, cout, k, style, demodulate=True, up=False):
        super().__init__()
        self.cout, self.k, self.demodulate, self.up = cout, k, demodulate, up
        self.modulation = nn.Linear(style, cin)
        self.weight = nn.Parameter(torch.randn(1, cout, cin, k, k))

    def forward(self, x, style):
        c = x.shape[1]
        weight = self.weight * self.modulation(style).view(1, 1, c, 1, 1)
        if self.demodulate:
            weight = weight * torch.rsqrt(weight.pow(2).sum([2, 3, 4]) + 1e-8).view(1, self.cout, 1, 1, 1)
        if self.up:
            x = F.interpolate(x, scale_factor=2, mode='bilinear', align_corners=False)
        return F.conv2d(x, weight.view(self.cout, c, self.k, self.k), padding=self.k // 2)


class StyleConv(nn.Module):
    def __init__(self, cin, cout, style, up=False):
        super().__init__()
        self.modulated_conv = ModulatedConv2d(cin, cout, 3, style, True, up)
        self.weight = nn.Parameter(torch.zeros(1))
        self.bias = nn.Parameter(torch.zeros(1, cout, 1, 1))

    def forward(self, x, style, noise):
        out = self.modulated_conv(x, style) * 2 ** 0.5
        return F.leaky_relu(out + self.weight * noise + self.bias, 0.2)


class ToRGB(nn.Module):
    def __init__(self, cin, style):
        super().__init__()
        self.modulated_conv = ModulatedConv2d(cin, 3, 1, style, False)
        self.bias = nn.Parameter(torch.zeros(1, 3, 1, 1))

    def forward(self, x, style, skip=None):
        out = self.modulated_conv(x, style) + self.bias
        if skip is not None:
            out = out + F.interpolate(skip, scale_factor=2, mode='bilinear', align_corners=False)
        return out


class ConstantInput(nn.Module):
    def __init__(self, c, size):
        super().__init__()
        self.weight = nn.Parameter(torch.randn(1, c, size, size))


class NormStyleCode(nn.Module):
    def forward(self, x):
        return x


def channels(narrow, multiplier=2):
    out = {2 ** i: int(512 * narrow) for i in range(2, 6)}
    out.update({64: int(256 * multiplier * narrow), 128: int(128 * multiplier * narrow), 256: int(64 * multiplier * narrow), 512: int(32 * multiplier * narrow)})
    return out


class Decoder(nn.Module):
    def __init__(self, log_size=9, style=512):
        super().__init__()
        ch = channels(1)
        mlp = [NormStyleCode()]
        for _ in range(8):
            mlp += [nn.Linear(style, style), nn.LeakyReLU(0.2)]
        self.style_mlp = nn.Sequential(*mlp)   # in the weights file; not used, because the encoder gives the style itself
        self.constant_input = ConstantInput(ch[4], 4)
        self.style_conv1 = StyleConv(ch[4], ch[4], style)
        self.to_rgb1 = ToRGB(ch[4], style)
        self.style_convs, self.to_rgbs, self.noises = nn.ModuleList(), nn.ModuleList(), nn.Module()
        for i in range((log_size - 2) * 2 + 1):
            r = 2 ** ((i + 5) // 2)
            self.noises.register_buffer('noise%d' % i, torch.randn(1, 1, r, r))
        cin = ch[4]
        for i in range(3, log_size + 1):
            cout = ch[2 ** i]
            self.style_convs.append(StyleConv(cin, cout, style, up=True))
            self.style_convs.append(StyleConv(cout, cout, style))
            self.to_rgbs.append(ToRGB(cout, style))
            cin = cout

    def forward(self, latent, conditions):
        noise = [getattr(self.noises, 'noise%d' % i) for i in range(len(self.style_convs) + 1)]
        out = self.style_conv1(self.constant_input.weight, latent[:, 0], noise[0])
        skip = self.to_rgb1(out, latent[:, 1])
        i = 1
        for n, rgb in enumerate(self.to_rgbs):
            out = self.style_convs[2 * n](out, latent[:, i], noise[2 * n + 1])
            if i < len(conditions):   # half of the channels take the photo's own features
                half = out.shape[1] // 2
                out = torch.cat([out[:, :half], out[:, half:] * conditions[i - 1] + conditions[i]], 1)
            out = self.style_convs[2 * n + 1](out, latent[:, i + 1], noise[2 * n + 2])
            skip = rgb(out, latent[:, i + 2], skip)
            i += 2
        return skip


class ResBlock(nn.Module):
    def __init__(self, cin, cout, scale):
        super().__init__()
        self.conv1 = nn.Conv2d(cin, cin, 3, 1, 1)
        self.conv2 = nn.Conv2d(cin, cout, 3, 1, 1)
        self.skip = nn.Conv2d(cin, cout, 1, bias=False)
        self.scale = scale

    def resize(self, x):
        return F.interpolate(x, scale_factor=self.scale, mode='bilinear', align_corners=False)

    def forward(self, x):
        out = self.resize(F.leaky_relu(self.conv1(x), 0.2))
        return F.leaky_relu(self.conv2(out), 0.2) + self.skip(self.resize(x))


class GFPGAN(nn.Module):
    def __init__(self, log_size=9, style=512):
        super().__init__()
        ch = channels(0.5)
        self.steps, self.style = log_size - 2, style
        self.conv_body_first = nn.Conv2d(3, ch[2 ** log_size], 1)
        cin = ch[2 ** log_size]
        self.conv_body_down = nn.ModuleList()
        for i in range(log_size, 2, -1):
            self.conv_body_down.append(ResBlock(cin, ch[2 ** (i - 1)], 0.5))
            cin = ch[2 ** (i - 1)]
        self.final_conv = nn.Conv2d(cin, ch[4], 3, 1, 1)
        cin = ch[4]
        self.conv_body_up, self.toRGB, self.condition_scale, self.condition_shift = nn.ModuleList(), nn.ModuleList(), nn.ModuleList(), nn.ModuleList()
        for i in range(3, log_size + 1):
            cout = ch[2 ** i]
            self.conv_body_up.append(ResBlock(cin, cout, 2))
            self.toRGB.append(nn.Conv2d(cout, 3, 1))   # training only
            for group in (self.condition_scale, self.condition_shift):
                group.append(nn.Sequential(nn.Conv2d(cout, cout, 3, 1, 1), nn.LeakyReLU(0.2), nn.Conv2d(cout, cout, 3, 1, 1)))
            cin = cout
        self.final_linear = nn.Linear(ch[4] * 16, (log_size * 2 - 2) * style)
        self.stylegan_decoder = Decoder(log_size, style)

    def forward(self, x):
        feat = F.leaky_relu(self.conv_body_first(x), 0.2)
        skips = []
        for block in self.conv_body_down:
            feat = block(feat)
            skips.insert(0, feat)
        feat = F.leaky_relu(self.final_conv(feat), 0.2)
        latent = self.final_linear(feat.view(1, -1)).view(1, -1, self.style)
        conditions = []
        for i in range(self.steps):
            feat = self.conv_body_up[i](feat + skips[i])
            conditions += [self.condition_scale[i](feat), self.condition_shift[i](feat)]
        return self.stylegan_decoder(latent, conditions)


def half_weights(model):
    """Stores every large weight as 16-bit and widens it again in the graph (the engine does that once, at the start)."""
    nodes, n = [], 0
    for t in model.graph.initializer:
        if t.data_type != TensorProto.FLOAT or np.prod(t.dims) < 256:
            continue
        a, name = numpy_helper.to_array(t), t.name
        small = numpy_helper.from_array(a.astype(np.float16), name + '_f16')
        t.CopyFrom(small)
        nodes.append(helper.make_node('Cast', [name + '_f16'], [name], to=TensorProto.FLOAT, name='Widen_%d' % n))
        n += 1
    for node in reversed(nodes):
        model.graph.node.insert(0, node)
    return n


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--weights', required=True)
    p.add_argument('--out', required=True)
    o = p.parse_args()
    net = GFPGAN().eval()
    state = torch.load(o.weights, map_location='cpu', weights_only=True)
    net.load_state_dict(state.get('params_ema', state.get('params')), strict=True)
    x = torch.rand(1, 3, 512, 512) * 2 - 1
    with torch.no_grad():
        want = net(x).numpy()
        torch.onnx.export(net, x, o.out, input_names=['input'], output_names=['output'], opset_version=17, do_constant_folding=True, dynamo=False)
    model = onnx.load(o.out)
    print('16-bit weights:', half_weights(model))
    onnx.checker.check_model(model)
    onnx.save(model, o.out)
    try:
        import onnxruntime
        got = onnxruntime.InferenceSession(o.out, providers=['CPUExecutionProvider']).run(None, {'input': x.numpy()})[0]
        print('largest difference from the official weights (0..255): %.3f' % (np.abs(got - want).max() * 127.5), 'mean %.4f' % (np.abs(got - want).mean() * 127.5))
    except ImportError:
        print('onnxruntime is not installed, so the result was not compared')
    print('nodes', len(model.graph.node), 'parameters %.1f million' % (sum(q.numel() for q in net.parameters()) / 1e6), math.ceil(len(model.SerializeToString()) / 1e6), 'MB')


if __name__ == '__main__':
    main()
