/* Deployment infrastructure (infra/, scripts/deploy.sh, scripts/models-backup.js). No browser, no network, no AWS. */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const TEMPLATE = 'infra/cloudformation/justedit.json';
const AGENTS = 'infra/cloudformation/justedit-agents.json';
const tpl = () => JSON.parse(read(TEMPLATE));
const atpl = () => JSON.parse(read(AGENTS));
const aclRules = (t) => t.Resources.WebAcl.Properties.Rules.map((r) => (r['Fn::If'] ? r['Fn::If'][1] : r));
const res = (t, type) => Object.entries(t.Resources).filter(([, r]) => r.Type === type);
const csp = (p) => p.SecurityHeadersConfig.ContentSecurityPolicy.ContentSecurityPolicy;
const directive = (c, name) => (c.split(';').map((s) => s.trim()).find((s) => s.indexOf(name + ' ') === 0) || '');

module.exports = {
  'the CloudFormation template is valid JSON and matches infra/build-template.js': async ({ h }) => {
    const bt = require(path.join(ROOT, 'infra', 'build-template.js'));
    h.assert(bt.build('site') === read(TEMPLATE).replace(/\r\n/g, '\n'), TEMPLATE + ' is stale: run node infra/build-template.js');
    h.assert(bt.build('agents') === read(AGENTS).replace(/\r\n/g, '\n'), AGENTS + ' is stale: run node infra/build-template.js');
    for (const { Resources } of [tpl(), atpl()]) {
      const acl = Resources.WebAcl.Properties;
      h.assert(/^[A-Za-z0-9=:#@/., -]+$/.test(acl.Description), 'valid WAF description');
      for (const resource of Object.values(Resources)) {
        const p = resource.Properties;
        if (p.ResponseHeadersPolicyConfig) h.assert(p.ResponseHeadersPolicyConfig.Comment.length <= 128, 'CloudFront policy comment length');
        if (p.Namespace === 'AWS/WAFV2') h.assert(JSON.stringify(p.Dimensions.find(d => d.Name === 'WebACL').Value) === JSON.stringify(acl.VisibilityConfig.MetricName), 'alarm uses ACL metric');
      }
    }
    const t = tpl();
    h.assert(t.AWSTemplateFormatVersion === '2010-09-09', 'template version');
    let lint = null;
    try { execFileSync('cfn-lint', ['--version'], { stdio: 'ignore' }); lint = true; } catch (e) { lint = false; }
    if (lint) [TEMPLATE, AGENTS].forEach((f) => execFileSync('cfn-lint', [path.join(ROOT, f)], { stdio: 'pipe' }));
  },
  'the site bucket is private, versioned, encrypted and read only through Origin Access Control': async ({ h }) => {
    const t = tpl();
    const b = t.Resources.SiteBucket.Properties;
    const pab = b.PublicAccessBlockConfiguration;
    h.assert(pab.BlockPublicAcls && pab.BlockPublicPolicy && pab.IgnorePublicAcls && pab.RestrictPublicBuckets, 'all four public access blocks');
    h.assert(b.VersioningConfiguration.Status === 'Enabled', 'versioning');
    h.assert(b.BucketEncryption.ServerSideEncryptionConfiguration[0].ServerSideEncryptionByDefault.SSEAlgorithm, 'SSE');
    h.assert(b.LifecycleConfiguration.Rules.some((r) => r.NoncurrentVersionExpiration), 'old versions expire');
    h.assert(!b.WebsiteConfiguration, 'no S3 website endpoint');
    h.assert(res(t, 'AWS::CloudFront::OriginAccessControl').length === 1, 'one OAC');
    const origin = t.Resources.Distribution.Properties.DistributionConfig.Origins[0];
    h.assert(origin.OriginAccessControlId && origin.OriginAccessControlId.Ref === 'OriginAccessControl', 'origin uses OAC');
    const stm = t.Resources.SiteBucketPolicy.Properties.PolicyDocument.Statement;
    stm.filter((s) => s.Effect === 'Allow').forEach((s) => {
      h.assert(s.Principal && s.Principal.Service === 'cloudfront.amazonaws.com', 'allow only CloudFront: ' + s.Sid);
      h.assert((s.Action === 's3:GetObject' || s.Action === 's3:ListBucket'), 'read only: ' + s.Sid);
      h.assert(s.Condition && s.Condition.StringEquals['AWS:SourceArn'], 'scoped to this distribution');
    });
  },
  'CloudFront: HTTP/3, TLS 1.2 2021, compression, per-path headers and error pages': async ({ h }) => {
    const d = tpl().Resources.Distribution.Properties.DistributionConfig;
    h.assert(d.HttpVersion === 'http2and3', 'HTTP/3');
    h.assert(d.ViewerCertificate.MinimumProtocolVersion === 'TLSv1.2_2021', 'TLS minimum');
    h.assert(d.Logging && d.Logging.Bucket, 'logging');
    const all = [d.DefaultCacheBehavior].concat(d.CacheBehaviors);
    all.forEach((b) => { h.assert(b.Compress === true && b.ViewerProtocolPolicy === 'redirect-to-https', 'compress + https: ' + (b.PathPattern || 'default')); h.assert(b.ResponseHeadersPolicyId, 'headers policy: ' + (b.PathPattern || 'default')); });
    const by = (p) => d.CacheBehaviors.find((b) => b.PathPattern === p);
    h.assert(by('/studio/*').ResponseHeadersPolicyId.Ref === 'HeadersSite', 'main site /studio/* uses the plain site policy');
    h.assert(!tpl().Resources.HeadersStudio && read(TEMPLATE).indexOf('127.0.0.1') < 0, 'main site template never mentions 127.0.0.1');
    h.assert(by('/embed/*').ResponseHeadersPolicyId.Ref === 'HeadersEmbed', 'embed policy on /embed/*');
    h.assert(d.DefaultCacheBehavior.ResponseHeadersPolicyId.Ref === 'HeadersSite', 'site policy by default');
    h.assert(by('/models/*').CachePolicyId.Ref === 'CacheImmutable', '/models/* immutable');
    h.assert(by('/sw.js').CachePolicyId.Ref === 'CacheShort', 'sw.js short');
    const short = tpl().Resources.CacheShort.Properties.CachePolicyConfig;
    h.assert(short.MaxTTL <= 60, 'short cache at most 60 s');
    h.assert(!d.CustomErrorResponses.some((e) => e.ErrorCode === 403) && d.CustomErrorResponses.some((e) => e.ErrorCode === 404 && e.ResponsePagePath === '/404.html'), '404 page, and WAF 403s not masked');
    h.assert(tpl().Resources.ViewerRequestFunction.Properties.FunctionCode === read('infra/cloudfront/viewer-request.js').replace(/\r\n/g, '\n'), 'function code is the reviewed file');
  },
  'the folder redirect stays on this site, whatever the address': async ({ h }) => {
    const run = new Function(read('infra/cloudfront/viewer-request.js') + '\nreturn handler;')();
    const go = (uri) => run({ request: { uri, method: 'GET', headers: { host: { value: 'justedit.io' } }, querystring: {} } });
    h.assert.equal(go('/studio').headers.location.value, '/studio/', 'an ordinary folder');
    ['//evil.example/x', '///evil.example', '/\\evil.example/x', '//evil.example'].forEach((u) => {
      const r = go(u);
      if (r.statusCode) h.assert.equal(new URL(r.headers.location.value, 'https://justedit.io/').origin, 'https://justedit.io', u + ' → ' + r.headers.location.value);
    });
  },
  'only the /studio/* policy reaches 127.0.0.1, and nothing wider than the spec': async ({ h }) => {
    const site = JSON.parse(read('infra/cloudfront/response-headers-policy.json'));
    const embed = JSON.parse(read('infra/cloudfront/response-headers-policy-embed.json'));
    const studio = JSON.parse(read('infra/cloudfront/response-headers-policy-studio.json'));
    h.assert(csp(site).indexOf('127.0.0.1') < 0 && csp(embed).indexOf('127.0.0.1') < 0, 'site and embed policies do not mention 127.0.0.1');
    const c = csp(studio);
    const cs = directive(c, 'connect-src');
    h.assert(/\shttp:\/\/127\.0\.0\.1:\*(\s|$)/.test(cs), 'studio connect-src has http://127.0.0.1:*');
    h.assert(!/localhost|0\.0\.0\.0|\[::1\]|http:\/\/\*|\shttp:(\s|$)|\s\*(\s|$)|ws:/.test(cs), 'studio connect-src adds nothing else local or plain http: ' + cs);
    h.assert(cs.replace(' http://127.0.0.1:*', '') === directive(csp(site), 'connect-src'), 'connect-src otherwise identical to the site policy');
    h.assert(directive(c, 'frame-ancestors') === "frame-ancestors 'none'", "frame-ancestors 'none'");
    h.assert(studio.SecurityHeadersConfig.FrameOptions.FrameOption === 'DENY', 'X-Frame-Options DENY');
    h.assert(studio.SecurityHeadersConfig.StrictTransportSecurity.AccessControlMaxAgeSec >= 31536000, 'HSTS');
    h.assert(studio.SecurityHeadersConfig.ContentTypeOptions.Override, 'nosniff');
    h.assert(studio.SecurityHeadersConfig.ReferrerPolicy.ReferrerPolicy === 'no-referrer', 'no-referrer');
    [site, embed, studio].forEach((p) => h.assert(!/connect-src \*/.test(csp(p)), p.Name + ' has no connect-src *'));
    [site, embed, studio].forEach((p) => h.assert(!(p.CorsConfig), p.Name + ' adds no CORS headers on static paths'));
  },
  'WAF: managed rules, generous rate limits, Count by default, models exempt': async ({ h }) => {
    const t = tpl();
    h.assert(t.Parameters.WafMode.Default === 'Count', 'WafMode defaults to Count');
    const acl = t.Resources.WebAcl.Properties;
    h.assert(acl.Scope === 'CLOUDFRONT' && acl.DefaultAction.Allow, 'CloudFront scope, allow by default');
    const rules = acl.Rules.map((r) => (r['Fn::If'] ? r['Fn::If'][1] : r));
    const names = rules.map((r) => r.Name);
    ['AWSManagedRulesCommonRuleSet', 'AWSManagedRulesKnownBadInputsRuleSet', 'AWSManagedRulesAmazonIpReputationList', 'AWSManagedRulesAnonymousIpList', 'AWSManagedRulesBotControlRuleSet']
      .forEach((n) => h.assert(names.indexOf(n) >= 0, n));
    rules.forEach((r) => {
      const a = r.Action || r.OverrideAction;
      const countOnly = a.Count !== undefined;
      h.assert(countOnly || (a['Fn::If'] && a['Fn::If'][0] === 'WafBlocks' && a['Fn::If'][2].Count !== undefined), r.Name + ' counts unless WafMode=Block');
    });
    ['AWSManagedRulesAnonymousIpList', 'AWSManagedRulesBotControlRuleSet'].forEach((n) => h.assert(rules.find((r) => r.Name === n).OverrideAction.Count, n + ' is count only'));
    h.assert(Number(t.Parameters.RateLimitPerIp.Default) >= 20000 && t.Parameters.RateLimitPerIp.MinValue >= 10000, 'per-IP page limit >= 20000 / 5 min');
    h.assert(Number(t.Parameters.RateLimitFloodPerIp.Default) >= 100000, 'flood backstop >= 100000 / 5 min');
    h.assert(Number(t.Parameters.RateLimitWritesPerIp.Default) >= 1000, 'write limit >= 1000 / 5 min');
    const rate = rules.filter((r) => r.Statement.RateBasedStatement);
    h.assert(rate.length >= 2, 'rate rules present');
    rate.forEach((r) => {
      const s = JSON.stringify(r.Statement.RateBasedStatement.ScopeDownStatement || {});
      const writes = /"Method"/.test(s);
      h.assert(writes || (/NotStatement/.test(s) && /\/models\//.test(s)), r.Name + ' does not count /models/');
    });
    h.assert(rules.some((r) => r.Statement.SizeConstraintStatement), 'size constraint rules');
    h.assert(!/GeoMatchStatement/.test(JSON.stringify(acl)), 'no geo blocking');
    h.assert(!/"Quantity"/.test(JSON.stringify(t)), 'no CloudFront API Quantity keys in the template');
    const lp = JSON.stringify(t.Resources.LogBucketPolicy || {});
    h.assert(/logging.s3.amazonaws.com/.test(lp) && /aws:SourceAccount/.test(lp) && /SecureTransport/.test(lp), 'log bucket accepts S3 access logs, TLS only');
    const dc = t.Resources.Distribution.Properties.DistributionConfig;
    h.assert(!dc.CustomErrorResponses.some((e) => e.ErrorCode === 403), 'WAF 403 blocks are not masked as 404');
    h.assert(dc.CacheBehaviors.filter((b) => /photos|img|fonts/.test(b.PathPattern)).every((b) => b.CachePolicyId.Ref === 'CacheHonor'), 'photos/img/fonts not immutable');
    h.assert(/GenericRFI_QUERYARGUMENTS/.test(JSON.stringify(acl)), 'RFI query rule counted (agent links carry http://127.0.0.1)');
    h.assert(t.Resources.CostBudget && t.Resources.Alarm5xx && t.Resources.AlarmWafBlocked, 'budget and alarms');
  },
  'deploy.sh: dry run by default, secrets and scratch never uploaded, sw.js last, narrow invalidation': async ({ h }) => {
    const d = read('scripts/deploy.sh').replace(/\r\n/g, '\n');
    h.assert(/^DRY=1$/m.test(d) && /--apply\) DRY=0/.test(d), 'dry run unless --apply');
    ['secrets/*', '*.key.json', '.env*', '.benchtmp/*', 'tests/*', 'node_modules/*', 'dist/*', 'scripts/*', 'infra/*', '.git/*']
      .forEach((x) => h.assert(d.indexOf('--exclude "' + x + '"') >= 0, 'excludes ' + x));
    const siteSec = d.slice(d.indexOf('if [ "$TARGET" = site ]; then'));
    const sw = siteSec.indexOf('"sw.js"'); const html = siteSec.indexOf('"*.html"'); const fonts = siteSec.indexOf('"assets/fonts/*"');
    h.assert(fonts > 0 && fonts < html && html < sw, 'long-lived first, pages next, sw.js last');
    const ag = d.slice(d.indexOf('if [ "$TARGET" = agents ]'), d.indexOf('if [ "$TARGET" = site ]; then'));
    const agSw = ag.indexOf('s3 cp "$AGENTS_SW" "$DEST/sw.js"');
    h.assert(agSw > 0 && ag.indexOf('"assets/fonts/*"') < agSw && ag.lastIndexOf('"studio/*"') < agSw, 'agents: its own sw.js (dist/agents/sw.js) last too');
    h.assert(d.indexOf('--paths "/*"') < 0, 'no blanket /* invalidation');
    h.assert(/INV=\([^)]*"\/sw\.js"/.test(d) && !/INV=\([^)]*\/models/.test(d) && /INV=\([^)]*"\/assets\/photos\/\*"/.test(d), 'invalidates short-cached paths and in-place photos');
    h.assert(/s3 sync "\$MB" "\$DEST\/models\/"[^\n]*\n[^\n]*immutable|CC_YEAR/.test(d), 'models upload immutable');
    h.assert(!/s3 sync[^\n]*--delete[^\n]*models/.test(d), 'models never deleted');
  },
  'both deployment targets ship indexed icons, license notices, tool media and OCR data': async ({ h }) => {
    const script = read('scripts/deploy.sh').replace(/\r\n/g, '\n');
    const shared = script.split('runtime_assets_up() {')[1].split('\n}')[0];
    for (const pattern of ['assets/data/*.json', 'assets/data/*.json.gz', 'assets/media/*.mp4', 'assets/media/*.webm', 'assets/models/*.txt', 'assets/models/*.traineddata']) {
      h.assert(shared.includes('"' + pattern + '"'), 'missing shared upload pattern ' + pattern);
    }
    for (const target of ['site', 'agents']) {
      const section = script.split('if [ "$TARGET" = ' + target + ' ]; then\n')[1].split('catalog_up')[0];
      h.assert(section.includes('runtime_assets_up'), target + ' must upload runtime assets before publishing pages');
      h.assert(section.includes('"assets/vendor/*"'), target + ' must ship bundled licenses');
    }
  },
  'models-backup: dry run lists pinned models with hashes and writes nothing': async ({ h }) => {
    const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'le-mb-'));
    const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'models-backup.js'), '--dry-run', '--out', tmp], { encoding: 'utf8' });
    h.assert(/models\/[0-9a-f]{64}\/\S+\.onnx/.test(out), 'prints content-addressed keys');
    h.assert(/aws s3 sync .* s3:\/\/<bucket>\/models\//.test(out) && /immutable/.test(out), 'prints the upload command');
    h.assert(/ppocr5-devanagari-rec[^\n]+\n\s+source https:\/\/huggingface\.co\/PaddlePaddle\/devanagari_PP-OCRv5/.test(out), 'OCR backup uses the matching reader source');
    h.assert(!/\.dict\.txt/.test(out), 'site-only dictionaries are not downloaded as model backups');
    h.assert(fs.readdirSync(tmp).length === 0, 'dry run writes nothing');
    fs.rmdirSync(tmp);
    h.assert(/^\/dist\/$/m.test(read('.gitignore')), 'dist/ is git-ignored');
  },
  'agents stack: own bucket, distribution, ACL, cache policies and alarms; only its /studio/* reaches 127.0.0.1': async ({ h }) => {
    const t = atpl(); const m = tpl();
    h.assert(!t.Resources.CostBudget && m.Resources.CostBudget, "one service budget across both stacks");
    h.assert(t.Parameters.DomainName.Default === 'agents.justedit.io' && t.Parameters.AlternateDomainNames.Default === 'agents.justedit.io', 'agents domain only');
    h.assert(m.Parameters.AlternateDomainNames.Default.indexOf('agents.') < 0, 'main site does not alias the agents host');
    ['SiteBucket', 'Distribution', 'WebAcl', 'OriginAccessControl', 'CacheImmutable', 'CacheShort', 'Alarm5xx', 'AlarmBytes', 'AlarmModelsBytes', 'AlarmWafModels']
      .forEach((k) => h.assert(t.Resources[k], 'agents has its own ' + k));
    h.assert(t.Resources.WebAcl.Properties.Name['Fn::Sub'] === 'justedit-${AWS::StackName}', 'ACL named per stack (separate stacks, separate ACLs)');
    const pab = t.Resources.SiteBucket.Properties.PublicAccessBlockConfiguration;
    h.assert(pab.BlockPublicAcls && pab.BlockPublicPolicy && pab.IgnorePublicAcls && pab.RestrictPublicBuckets, 'agents bucket private');
    const d = t.Resources.Distribution.Properties.DistributionConfig;
    h.assert(d.Origins[0].OriginAccessControlId.Ref === 'OriginAccessControl', 'agents origin uses OAC');
    h.assert(d.WebACLId['Fn::If'][1]['Fn::GetAtt'][0] === 'WebAcl', 'agents distribution uses its own ACL');
    const by = (p) => d.CacheBehaviors.find((b) => b.PathPattern === p);
    const manifest = by('/models/manifest.json');
    h.assert(manifest.CachePolicyId.Ref === 'CacheHonor' && manifest.ResponseHeadersPolicyId.Ref === 'HeadersCors' && d.CacheBehaviors.indexOf(manifest) < d.CacheBehaviors.indexOf(by('/models/*')), 'mutable manifest overrides immutable model behavior');
    h.assert(by('/studio/*').ResponseHeadersPolicyId.Ref === 'HeadersStudio', 'agents /studio/* has the 127.0.0.1 policy');
    h.assert(d.DefaultCacheBehavior.ResponseHeadersPolicyId.Ref === 'HeadersSite', 'agents default is the plain site policy');
    h.assert(by('/models/*').CachePolicyId.Ref === 'CacheImmutable' && by('/downloads/*'), 'models immutable, downloads served');
    [d.DefaultCacheBehavior].concat(d.CacheBehaviors).forEach((b) => h.assert(b.AllowedMethods.indexOf('POST') < 0, 'agents origin is read only: ' + (b.PathPattern || 'default')));
    const hs = t.Resources.HeadersStudio.Properties.ResponseHeadersPolicyConfig;
    h.assert(/connect-src [^;]*http:\/\/127\.0\.0\.1:\*/.test(hs.SecurityHeadersConfig.ContentSecurityPolicy.ContentSecurityPolicy) && hs.SecurityHeadersConfig.ReferrerPolicy.ReferrerPolicy === 'no-referrer', 'agents studio CSP + no-referrer');
    const site = t.Resources.HeadersSite.Properties.ResponseHeadersPolicyConfig;
    h.assert(site.SecurityHeadersConfig.ContentSecurityPolicy.ContentSecurityPolicy.indexOf('127.0.0.1') < 0, 'agents non-studio paths have no 127.0.0.1');
  },
  'agents WAF: Count by default, limits >= 30-50 agent sizing, models exempt but backstopped': async ({ h }) => {
    const t = atpl();
    const { AGENT_LIMITS, LIMITS } = require(path.join(ROOT, 'infra', 'build-template.js'));
    h.assert(t.Parameters.WafMode.Default === 'Count', 'Count first');
    const rules = aclRules(t);
    rules.forEach((r) => { const a = r.Action || r.OverrideAction; h.assert(a.Count !== undefined || (a['Fn::If'] && a['Fn::If'][2].Count !== undefined), r.Name + ' counts unless Block'); });
    /* 50 agents x 1 studio tab/min x ~20 page-class requests x 5 min = 5000; 6x headroom. */
    h.assert(Number(t.Parameters.RateLimitPerIp.Default) >= 30000 && AGENT_LIMITS.page >= LIMITS.page, 'agents page limit >= 30000 / 5 min');
    h.assert(Number(t.Parameters.RateLimitFloodPerIp.Default) >= 200000, 'agents flood >= 200000 / 5 min');
    const mr = rules.find((r) => r.Name === 'RatePerIpModels');
    h.assert(mr && JSON.stringify(mr.Statement).indexOf('/models/') > 0 && !/NotStatement/.test(JSON.stringify(mr.Statement)), 'models backstop scoped to /models/');
    /* 50 agents x a full model set (about 40 requests each, cold cache) = 2000; 2.5x headroom, and low enough to cap egress. */
    const ml = Number(t.Parameters.RateLimitModelsPerIp.Default);
    h.assert(ml >= 50 * 40 && ml <= 10000, 'models backstop sized for 50 agents, not unbounded: ' + ml);
    ['AlarmWafModels', 'AlarmWafRate'].forEach((k) => { const m = t.Resources[k].Properties.MetricName;
      h.assert(m['Fn::If'] && m['Fn::If'][0] === 'WafBlocks' && m['Fn::If'][1] === 'BlockedRequests' && m['Fn::If'][2] === 'CountedRequests', k + ' follows WafMode'); });
    h.assert(/ALL paths/.test(t.Resources.AlarmModelsBytes.Properties.AlarmDescription), 'egress alarm says it is distribution-wide');
    rules.filter((r) => r.Statement.RateBasedStatement && r.Name !== 'RatePerIpModels' && r.Name !== 'RatePerIpWrites')
      .forEach((r) => h.assert(/NotStatement/.test(JSON.stringify(r.Statement)) && /\/models\//.test(JSON.stringify(r.Statement)), r.Name + ' exempts /models/'));
    h.assert(t.Resources.AlarmModelsBytes.Properties.MetricName === 'BytesDownloaded', 'egress alarm');
  },
  'deploy.sh --target agents syncs only agent paths, studio build and models': async ({ h }) => {
    const d = read('scripts/deploy.sh').replace(/\r\n/g, '\n');
    h.assert(/--target\) TARGET="\$2"/.test(d) && /site\|agents\)/.test(d), '--target site|agents');
    h.assert(/AGENT_INCLUDE=\(/.test(d) && /"studio\/\*"/.test(d) && /"downloads\/\*"/.test(d), 'agent include list');
    h.assert(!/AGENT_INCLUDE=\([^)]*"(pdf-studio|embed|tools)\//.test(d), 'agents target does not ship the basic site pages');
    const md = read('docs/DEPLOY.md');
    h.assert(/App changes for the agent origin/.test(md) && /event\.origin/.test(md), 'DEPLOY.md lists app changes and the cross-origin file check');
  },
  'agents /models/* and /downloads/* send CORS for justedit.io only': async ({ h }) => {
    const t = atpl(); const d = t.Resources.Distribution.Properties.DistributionConfig;
    const by = (p) => d.CacheBehaviors.find((b) => b.PathPattern === p);
    ['/models/*', '/downloads/*'].forEach((p) => h.assert(by(p).ResponseHeadersPolicyId.Ref === 'HeadersCors', p + ' uses the CORS policy'));
    const c = t.Resources.HeadersCors.Properties.ResponseHeadersPolicyConfig.CorsConfig;
    h.assert(JSON.stringify(c.AccessControlAllowOrigins.Items) === JSON.stringify(['https://justedit.io', 'https://www.justedit.io']), 'exact origins, no *');
    h.assert(JSON.stringify(c.AccessControlAllowMethods.Items) === JSON.stringify(['GET', 'HEAD']) && c.AccessControlAllowCredentials === false && c.OriginOverride === true, 'GET/HEAD, no credentials, override');
    h.assert(by('/studio/*').ResponseHeadersPolicyId.Ref === 'HeadersStudio' && !tpl().Resources.HeadersCors, 'studio untouched; main site has no CORS policy');
  },
  'deploy.sh agents ships its own studio-only worker and its CRITICAL files, no home page, and keeps missing pro models': async ({ h }) => {
    const d = read('scripts/deploy.sh'); const inc = (d.match(/AGENT_INCLUDE=\(([^)]*)\)/) || [])[1] || '';
    const B = require(path.join(ROOT, 'scripts', 'build.js'));
    h.assert(Array.isArray(B.CRITICAL_AGENTS) && B.CRITICAL_AGENTS.indexOf('./') < 0 && B.CRITICAL_AGENTS.indexOf('./studio/') >= 0, 'agents CRITICAL: studio, no home page');
    h.assert(inc.indexOf('"index.html"') < 0 && inc.indexOf('"sw.js"') < 0, 'AGENT_INCLUDE has no main index.html and no site sw.js');
    ['"offline.html"', '"404.html"', '"manifest.webmanifest"', '"studio/*"', '"assets/*"'].forEach((x) => h.assert(inc.indexOf(x) >= 0, 'AGENT_INCLUDE has ' + x));
    B.CRITICAL_AGENTS.forEach((u) => {
      const rel = u.slice(2);
      h.assert(inc.indexOf('"' + rel + '"') >= 0 || inc.indexOf('"' + rel.split('/')[0] + '/*"') >= 0, 'CRITICAL_AGENTS ' + u + ' shipped to agents');
    });
    const list = B.agentsPrecache();
    h.assert(B.CRITICAL_AGENTS.every((u) => list.includes(u)) && !list.includes('./') && list.every((u) => /^\.\/(studio\/|assets\/|offline\.html$|manifest)/.test(u)), 'agents precache: studio and assets only');
    const src = B.swSource({ files: list, critical: B.CRITICAL_AGENTS });
    h.assert(src.indexOf(JSON.stringify(B.CRITICAL_AGENTS)) > 0, 'agents worker carries CRITICAL_AGENTS');
    const ag = d.slice(d.indexOf('if [ "$TARGET" = agents ]'), d.indexOf('if [ "$TARGET" = site ]; then'));
    h.assert(/dist\/agents\/sw\.js/.test(ag) && /--exclude "sw\.js"/.test(ag), 'agents upload dist/agents/sw.js; the delete pass leaves it alone');
    h.assert(/--delete/.test(ag) && /KEEP_PRO\[@\]/.test(ag.slice(ag.indexOf('--delete') - 400)), 'agents delete keeps missing pro/upscale models');
  },
  'agent downloads: agent-kit.zip, mcp.json and SHA256SUMS are built (npm pack covered by build-agent-downloads.js)': async ({ h }) => {
    const D = require(path.join(ROOT, 'scripts', 'build-agent-downloads.js'));
    const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'le-ad-'));
    const r = D.build({ skipPack: !process.env.LE_TEST_NPM_PACK, out: tmp });
    ['agent-kit.zip', 'mcp.json', 'SHA256SUMS'].forEach((f) => h.assert(fs.existsSync(path.join(tmp, f)), f + ' written'));
    const z = fs.readFileSync(path.join(tmp, 'agent-kit.zip'));
    h.assert(z.readUInt32LE(0) === 0x04034b50 && z.indexOf('agent-kit/AGENTS.md') > 0, 'zip holds agent-kit/AGENTS.md');
    h.assert(Object.values(JSON.parse(fs.readFileSync(path.join(tmp, 'mcp.json'), 'utf8')).mcpServers).some(server => server.command === 'npx' && server.args.includes('mcp')), 'mcp.json');
    if (r.files.indexOf('justedit-cli.tgz') >= 0) h.assert(fs.readFileSync(path.join(tmp, 'justedit-cli.tgz')).readUInt16BE(0) === 0x1f8b, 'justedit-cli.tgz is gzip');
    fs.rmSync(tmp, { recursive: true, force: true });
  },
  'models-backup prints the agents bucket command with --target agents': async ({ h }) => {
    const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'le-mb-'));
    const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'models-backup.js'), '--dry-run', '--target', 'agents', '--out', tmp], { encoding: 'utf8' });
    h.assert(/s3:\/\/<agents-bucket>\/models\//.test(out) && /agents\.(?:justedit\.io|justedit\.io)\/models\//.test(out), 'agents bucket + URL');
    fs.rmdirSync(tmp);
  },
  'every file the offline worker, the packs and the page scripts need is in the site upload': async ({ h }) => {
    /* Reads the typed passes of the site target: NEVER wins over the includes, as in pass(). */
    const sh = read('scripts/deploy.sh');
    const glob = (p) => new RegExp('^' + p.split('*').map((x) => x.replace(/[.+^${}()|]/g, '\\$&')).join('.*') + '$');
    const quoted = (t) => [...t.matchAll(/"([^"]*)"/g)].map((m) => m[1]).filter((x) => x && x.indexOf('$') < 0);
    const never = quoted(sh.slice(sh.indexOf('NEVER=('), sh.indexOf('PUBLIC_DOCS=('))).map(glob);
    const common = sh.slice(sh.indexOf('runtime_assets_up() {'), sh.indexOf('catalog_up() {'));
    const site = common + sh.slice(sh.indexOf('if [ "$TARGET" = site ]; then\necho'), sh.indexOf('fi # TARGET=site'));
    const inc = site.split('\n').filter((l) => /^\s*(pass|images_up) /.test(l)).flatMap((l) => quoted(l.replace(/^\s*pass "[^"]*" "[^"]*"/, ''))).map(glob);
    const copied = [...common.matchAll(/s3 cp (\S+\.md) /g)].map((m) => m[1]);
    const up = (f) => copied.includes(f) || /^assets\/data\/templates\/gallery\/catalog/.test(f) || (inc.some((r) => r.test(f)) && !never.some((r) => r.test(f)));
    const file = (u) => { const k = u.replace(/^\.\//, '').split('?')[0]; return k === '' || k.endsWith('/') ? k + 'index.html' : k; };
    const B = require(path.join(ROOT, 'scripts', 'build.js'));
    const packs = JSON.parse(read('assets/data/packs.json')).packs.flatMap((p) => (p.files || []).map((x) => x.u));
    const need = [...new Set([...B.precacheList(), ...packs, 'examples/designs/hello-world.jedesign.json'].map(file))];
    h.assert(need.length > 500 && up('index.html') && !up('docs/DEPLOY.md') && !up('secrets/x.json'), 'the upload rules were read');
    const missing = need.filter((f) => !up(f));
    h.assert(!missing.length, 'not uploaded: ' + missing.slice(0, 20).join(', '));
  },
  'agent downloads and the site precache never include secrets, local scratch or build output': async ({ h }) => {
    const { assertClean } = require(path.join(ROOT, 'scripts', 'build-agent-downloads.js'));
    ['package/site/secrets/pixabay.key.json', 'package/site/.benchtmp/9.png', 'package/site/dist/models-backup/x.onnx', 'package/site/a/.env', 'package/cert.pem'].forEach((n) => {
      let refused = false; try { assertClean([n]); } catch (e) { refused = true; }
      h.assert(refused, 'not refused: ' + n);
    });
    h.assert(assertClean(['package/lib/cli.js', 'package/site/studio/index.html', 'package/site/assets/js/app.js']), 'normal files pass');
    const pre = read('tools/le-cli/scripts/prepack.js');
    ['secrets', 'dist', '.benchtmp'].forEach((d) => h.assert(pre.indexOf("'" + d + "'") > 0, 'prepack does not skip ' + d));
    h.assert(/FORBIDDEN/.test(pre), 'prepack has the forbidden-file stop');
    const list = require(path.join(ROOT, 'scripts', 'build.js')).precacheList();
    h.assert(!list.some((u) => /^\.\/(secrets|dist|\.)/.test(u)), 'the site precache lists secrets, dist or a dot folder');
  }
};
