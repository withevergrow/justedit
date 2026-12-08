"""Export the AI upscaler (Real-ESRGAN general x4v3, BSD-3-Clause) to ONNX. Called by `node scripts/fetch-models.js upscale`.

  python export_upscale.py --weights realesr-general-x4v3.pth --out assets/models/upscale/realesr-general-x4v3.onnx

The network is SRVGGNetCompact (64 features, 32 conv layers, x4, PReLU), re-declared here so no extra package is needed.
PReLU is written as relu(x) - a * relu(-x) and the pixel shuffle as DepthToSpace, so every node runs on onnxruntime-web's
WebGPU provider as well as on WASM. Input: float32 RGB in 0..1, shape [1, 3, H, W] (any H, W); output [1, 3, 4H, 4W].
Build-time only; nothing here runs in the browser.
"""
import argparse

import torch
import torch.nn as nn
import torch.nn.functional as F


class PReLU(nn.Module):
    def __init__(self, n):
        super().__init__()
        self.weight = nn.Parameter(torch.zeros(n))

    def forward(self, x):
        a = self.weight.view(1, -1, 1, 1)
        return F.relu(x) - a * F.relu(-x)


class SRVGGNetCompact(nn.Module):
    def __init__(self, num_feat=64, num_conv=32, upscale=4):
        super().__init__()
        self.upscale = upscale
        body = [nn.Conv2d(3, num_feat, 3, 1, 1), PReLU(num_feat)]
        for _ in range(num_conv):
            body += [nn.Conv2d(num_feat, num_feat, 3, 1, 1), PReLU(num_feat)]
        body.append(nn.Conv2d(num_feat, 3 * upscale * upscale, 3, 1, 1))
        self.body = nn.ModuleList(body)
        self.upsampler = nn.PixelShuffle(upscale)

    def forward(self, x):
        out = x
        for m in self.body:
            out = m(out)
        out = self.upsampler(out)
        return out + F.interpolate(x, scale_factor=self.upscale, mode='nearest')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--weights', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--opset', type=int, default=17)
    a = ap.parse_args()
    sd = torch.load(a.weights, map_location='cpu', weights_only=True)
    sd = sd.get('params_ema', sd.get('params', sd))
    net = SRVGGNetCompact()
    net.load_state_dict(sd, strict=True)
    net.eval()
    x = torch.rand(1, 3, 64, 64)
    with torch.no_grad():
        torch.onnx.export(net, x, a.out, input_names=['input'], output_names=['output'], opset_version=a.opset,
                          dynamic_axes={'input': {2: 'h', 3: 'w'}, 'output': {2: 'h4', 3: 'w4'}}, do_constant_folding=True, dynamo=False)
    print('wrote', a.out)


if __name__ == '__main__':
    main()
