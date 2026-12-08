#!/usr/bin/env node
/* Writes two CloudFormation stacks (deploy both in us-east-1) from the reviewed pieces in infra/cloudfront/:
 *   infra/cloudformation/justedit.json         the basic site, justedit.io (target "site")
 *   infra/cloudformation/justedit-agents.json  the agent platform, agents.justedit.io (target "agents"): its own
 *     bucket, distribution, WAF web ACL, cache policies and alarms. It serves the hosted studio used by
 *     `justedit link --studio hosted`, agent downloads (CLI tarball, agent kit, MCP config, docs) and the model backups.
 * Agent traffic therefore never loads justedit.io, and only the agents /studio/* policy reaches http://127.0.0.1:*.
 * Built from
 * pieces in infra/cloudfront/: the three response headers policies and the viewer-request function. Those files stay the
 * single source of truth; edit them, then run `node infra/build-template.js`. tests/infra-deploy.test.js fails when the
 * template is out of date. Nothing here talks to AWS. See docs/DEPLOY.md section 4.
 *
 * Template format is JSON (CloudFormation accepts JSON and YAML equally; JSON needs no parser in the tests). */
'use strict';
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const policy = (f) => JSON.parse(read('cloudfront/' + f));

/* Rate limits, requests per 5 minutes per client IP. Sized in docs/DEPLOY.md "How the limits fit 30-50 agents". */
const LIMITS = { page: 20000, write: 1000, flood: 100000 };
/* agents.justedit.io: 30-50 agents behind one IP each reopening studio tabs and fetching downloads. Models are not
 * counted by the page or flood rules; they get their own very high per-IP backstop plus an egress alarm and the budget. */
const AGENT_LIMITS = { page: 30000, write: 500, flood: 200000, models: 5000 };

const ifBlock = (block, count) => ({ 'Fn::If': ['WafBlocks', block, count] });
const vis = (name) => ({ SampledRequestsEnabled: true, CloudWatchMetricsEnabled: true, MetricName: name });
const startsWith = (p) => ({ ByteMatchStatement: { FieldToMatch: { UriPath: {} }, PositionalConstraint: 'STARTS_WITH', SearchString: p, TextTransformations: [{ Priority: 0, Type: 'NONE' }] } });
const not = (s) => ({ NotStatement: { Statement: s } });
const method = (m) => ({ ByteMatchStatement: { FieldToMatch: { Method: {} }, PositionalConstraint: 'EXACTLY', SearchString: m, TextTransformations: [{ Priority: 0, Type: 'NONE' }] } });
const tooMany = { CustomResponse: { ResponseCode: 429, ResponseHeaders: [{ Name: 'retry-after', Value: '60' }] } };

function managed(name, priority, opts) {
  opts = opts || {};
  const stmt = { ManagedRuleGroupStatement: { VendorName: 'AWS', Name: name } };
  if (opts.overrides) stmt.ManagedRuleGroupStatement.RuleActionOverrides = opts.overrides.map((r) => ({ Name: r, ActionToUse: { Count: {} } }));
  if (opts.config) stmt.ManagedRuleGroupStatement.ManagedRuleGroupConfigs = opts.config;
  if (opts.scopeDown) stmt.ManagedRuleGroupStatement.ScopeDownStatement = opts.scopeDown;
  return {
    Name: name, Priority: priority, Statement: stmt, VisibilityConfig: vis(name),
    OverrideAction: opts.countOnly ? { Count: {} } : ifBlock({ None: {} }, { Count: {} })
  };
}
function rule(name, priority, statement, response) {
  return { Name: name, Priority: priority, Statement: statement, VisibilityConfig: vis(name), Action: ifBlock({ Block: response || {} }, { Count: {} }) };
}

function make(target) {
const AG = target === 'agents';
const L = AG ? AGENT_LIMITS : LIMITS;
const staticPaths = { OrStatement: { Statements: [startsWith('/models/'), startsWith('/assets/')] } };
const notReadMethod = { AndStatement: { Statements: [not(method('GET')), not(method('HEAD')), not(method('OPTIONS'))] } };

const rules = [
  /* 1. Generous per-IP limit on pages and API-like traffic; static files and models are not counted here. */
  rule('RatePerIpPages', 10, { RateBasedStatement: { Limit: { Ref: 'RateLimitPerIp' }, AggregateKeyType: 'IP', EvaluationWindowSec: 300, ScopeDownStatement: not(staticPaths) } }, tooMany),
  /* 2. Writes: the site is static; the only legitimate POST is the rare Android share-target fallback. */
  rule('RatePerIpWrites', 20, { RateBasedStatement: { Limit: { Ref: 'RateLimitWritesPerIp' }, AggregateKeyType: 'IP', EvaluationWindowSec: 300, ScopeDownStatement: notReadMethod } }, tooMany),
  /* 3. Flood backstop over everything except /models/ (a whole model set is a handful of requests anyway). */
  rule('RatePerIpFlood', 30, { RateBasedStatement: { Limit: { Ref: 'RateLimitFloodPerIp' }, AggregateKeyType: 'IP', EvaluationWindowSec: 300, ScopeDownStatement: not(startsWith('/models/')) } }, tooMany),
  /* 4. Oversized requests. No real page uses a URL path over 2 KB or a query string over 4 KB. */
  rule('SizeUriPath', 40, { SizeConstraintStatement: { FieldToMatch: { UriPath: {} }, ComparisonOperator: 'GT', Size: 2048, TextTransformations: [{ Priority: 0, Type: 'NONE' }] } }),
  rule('SizeQueryString', 41, { SizeConstraintStatement: { FieldToMatch: { QueryString: {} }, ComparisonOperator: 'GT', Size: 4096, TextTransformations: [{ Priority: 0, Type: 'NONE' }] } }),
  managed('AWSManagedRulesAmazonIpReputationList', 50),
  /* Body size and missing User-Agent stay Count: share-target POSTs carry photos, and scripts may omit a User-Agent. */
  managed('AWSManagedRulesCommonRuleSet', 60, { overrides: ['SizeRestrictions_BODY', 'NoUserAgent_HEADER', 'GenericRFI_QUERYARGUMENTS', 'SizeRestrictions_QUERYSTRING', 'SizeRestrictions_URIPATH'] }),
  managed('AWSManagedRulesKnownBadInputsRuleSet', 70),
  /* VPNs, Tor and cloud hosts include real users and agents on cloud machines: count only, never block. */
  managed('AWSManagedRulesAnonymousIpList', 80, { countOnly: true }),
  { 'Fn::If': ['BotControlOn', managed('AWSManagedRulesBotControlRuleSet', 90, { countOnly: true, config: [{ AWSManagedRulesBotControlRuleSet: { InspectionLevel: 'COMMON' } }], scopeDown: not(staticPaths) }), { Ref: 'AWS::NoValue' }] }
];
/* Agents only: /models/ is exempt from the rules above, so a separate very high per-IP backstop covers it
   (a whole model set is a few dozen requests; 50 agents fetching every model stay far below this). */
if (AG) rules.splice(3, 0, rule('RatePerIpModels', 35, { RateBasedStatement: { Limit: { Ref: 'RateLimitModelsPerIp' }, AggregateKeyType: 'IP', EvaluationWindowSec: 300, ScopeDownStatement: startsWith('/models/') } }, tooMany));

const site = policy('response-headers-policy.json');
const embed = policy('response-headers-policy-embed.json');
const studio = policy('response-headers-policy-studio.json');
/* The JSON files use the CloudFront API shape (CustomHeadersConfig.Quantity); CloudFormation accepts only Items. */
/* Agents /models/* and /downloads/*: the main site fetches these cross-origin (last model fallback), so they need CORS.
 * Read only, exact origins, no credentials. The header comes from the policy, so Origin stays out of the cache key. */
const cors = (p) => { const c = JSON.parse(JSON.stringify(p)); c.Name = p.Name + '-cors'; c.Comment = 'Site headers plus CORS for justedit.io (models, downloads).';
  c.CorsConfig = { AccessControlAllowCredentials: false, OriginOverride: true, AccessControlMaxAgeSec: 86400,
    AccessControlAllowOrigins: { Items: ['https://justedit.io', 'https://www.justedit.io'] },
    AccessControlAllowMethods: { Items: ['GET', 'HEAD'] }, AccessControlAllowHeaders: { Items: ['Range'] },
    AccessControlExposeHeaders: { Items: ['Content-Length', 'Content-Range', 'ETag'] } }; return c; };
const named = (p) => { const c = JSON.parse(JSON.stringify(p)); if (c.CustomHeadersConfig) delete c.CustomHeadersConfig.Quantity; c.Name = { 'Fn::Sub': p.Name + '-${AWS::StackName}' }; return c; };

const cachePolicy = (name, min, def, max, comment) => ({
  Type: 'AWS::CloudFront::CachePolicy',
  Properties: { CachePolicyConfig: {
    Name: { 'Fn::Sub': 'justedit-' + name + '-${AWS::StackName}' }, Comment: comment, MinTTL: min, DefaultTTL: def, MaxTTL: max,
    ParametersInCacheKeyAndForwardedToOrigin: { EnableAcceptEncodingGzip: true, EnableAcceptEncodingBrotli: true,
      CookiesConfig: { CookieBehavior: 'none' }, HeadersConfig: { HeaderBehavior: 'none' }, QueryStringsConfig: { QueryStringBehavior: 'none' } }
  } }
});

const behaviour = (pattern, cache, headers, opts) => {
  opts = opts || {};
  const b = {
    TargetOriginId: 'site', ViewerProtocolPolicy: 'redirect-to-https', Compress: true,
    CachePolicyId: { Ref: cache }, ResponseHeadersPolicyId: { Ref: headers },
    AllowedMethods: opts.write ? ['GET', 'HEAD', 'OPTIONS', 'PUT', 'POST', 'PATCH', 'DELETE'] : ['GET', 'HEAD', 'OPTIONS'],
    CachedMethods: ['GET', 'HEAD']
  };
  if (pattern) b.PathPattern = pattern;
  if (!opts.noFunction) b.FunctionAssociations = [{ EventType: 'viewer-request', FunctionARN: { 'Fn::GetAtt': ['ViewerRequestFunction', 'FunctionMetadata.FunctionARN'] } }];
  return b;
};

const alarm = (name, metric, ns, dims, threshold, desc, stat) => ({
  Type: 'AWS::CloudWatch::Alarm', Condition: 'HasAlarmEmail',
  Properties: { AlarmName: { 'Fn::Sub': 'justedit-' + name + '-${AWS::StackName}' }, AlarmDescription: desc, Namespace: ns, MetricName: metric,
    Dimensions: dims, Statistic: stat || 'Average', Period: 300, EvaluationPeriods: 3, DatapointsToAlarm: 2, Threshold: threshold,
    ComparisonOperator: 'GreaterThanThreshold', TreatMissingData: 'notBreaching', AlarmActions: [{ Ref: 'AlarmTopic' }] }
});
const cfDims = [{ Name: 'DistributionId', Value: { Ref: 'Distribution' } }, { Name: 'Region', Value: 'Global' }];
const aclMetric = { 'Fn::Sub': 'justedit-${AWS::StackName}' };
const wafDims = (r) => [{ Name: 'WebACL', Value: aclMetric }, { Name: 'Rule', Value: r }];

const t = {
  AWSTemplateFormatVersion: '2010-09-09',
  Description: AG
    ? 'JustEdit agent platform (agents.justedit.io): hosted studio for justedit link, agent downloads, model backups. Private S3 + CloudFront (OAC) + its own WAF and alarms. Deploy in us-east-1. Generated by infra/build-template.js; see docs/DEPLOY.md section 11.'
    : 'JustEdit static site: private S3 + CloudFront (OAC) + WAF + alarms + budget. Deploy in us-east-1. Generated by infra/build-template.js; see docs/DEPLOY.md.',
  Parameters: {
    DomainName: { Type: 'String', Default: AG ? 'agents.justedit.io' : 'justedit.io' },
    AlternateDomainNames: { Type: 'CommaDelimitedList', Default: AG ? 'agents.justedit.io' : 'justedit.io,www.justedit.io', Description: 'Aliases on the distribution; all must be on the certificate.' },
    AcmCertificateArn: { Type: 'String', Description: 'ACM certificate in us-east-1 covering every alternate domain name.' },
    PriceClass: { Type: 'String', Default: 'PriceClass_All', AllowedValues: ['PriceClass_100', 'PriceClass_200', 'PriceClass_All'] },
    WafMode: { Type: 'String', Default: 'Count', AllowedValues: ['Count', 'Block'], Description: 'Count first. Switch to Block only after the runbook in docs/DEPLOY.md.' },
    EnableWaf: { Type: 'String', Default: 'true', AllowedValues: ['true', 'false'] },
    EnableBotControl: { Type: 'String', Default: 'false', AllowedValues: ['true', 'false'], Description: 'Bot Control (extra cost per request); always Count.' },
    RateLimitPerIp: { Type: 'Number', Default: L.page, MinValue: 10000, Description: 'Page/HTML requests per IP per 5 minutes (static files and models are not counted).' },
    RateLimitWritesPerIp: { Type: 'Number', Default: L.write, MinValue: 500, Description: 'Non-GET/HEAD/OPTIONS requests per IP per 5 minutes.' },
    RateLimitFloodPerIp: { Type: 'Number', Default: L.flood, MinValue: 50000, Description: 'All requests except /models/ per IP per 5 minutes (backstop).' },
    RateLimitModelsPerIp: AG ? { Type: 'Number', Default: L.models, MinValue: 500, Description: '/models/ requests per IP per 5 minutes (very high flood backstop; models are otherwise exempt).' } : undefined,
    AlarmEmail: { Type: 'String', Default: '', Description: 'Email for alarms and budget notices (confirm the subscription mail). Empty: no alarms.' },
    MonthlyBudgetUsd: AG ? undefined : { Type: 'Number', Default: 100, Description: 'Monthly CloudFront + S3 + WAF cost alarm, in USD.' },
    LogRetentionDays: { Type: 'Number', Default: 90 },
    NoncurrentVersionDays: { Type: 'Number', Default: 30, Description: 'Keep replaced or deleted site files this long (rollback window).' }
  },
  Conditions: {
    WafOn: { 'Fn::Equals': [{ Ref: 'EnableWaf' }, 'true'] },
    WafBlocks: { 'Fn::Equals': [{ Ref: 'WafMode' }, 'Block'] },
    BotControlOn: { 'Fn::Equals': [{ Ref: 'EnableBotControl' }, 'true'] },
    HasAlarmEmail: { 'Fn::Not': [{ 'Fn::Equals': [{ Ref: 'AlarmEmail' }, ''] }] },
    WafAlarms: { 'Fn::And': [{ Condition: 'WafOn' }, { Condition: 'HasAlarmEmail' }] }
  },
  Resources: {
    LogBucket: { Type: 'AWS::S3::Bucket', DeletionPolicy: 'Retain', UpdateReplacePolicy: 'Retain', Properties: {
      OwnershipControls: { Rules: [{ ObjectOwnership: 'BucketOwnerPreferred' }] }, /* CloudFront standard logs write with an ACL */
      PublicAccessBlockConfiguration: { BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true },
      BucketEncryption: { ServerSideEncryptionConfiguration: [{ ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } }] },
      LifecycleConfiguration: { Rules: [{ Id: 'expire-logs', Status: 'Enabled', ExpirationInDays: { Ref: 'LogRetentionDays' }, AbortIncompleteMultipartUpload: { DaysAfterInitiation: 7 } }] }
    } },
    LogBucketPolicy: { Type: 'AWS::S3::BucketPolicy', Properties: { Bucket: { Ref: 'LogBucket' }, PolicyDocument: { Version: '2012-10-17', Statement: [
      { Sid: 'S3ServerAccessLogs', Effect: 'Allow', Principal: { Service: 'logging.s3.amazonaws.com' }, Action: 's3:PutObject',
        Resource: { 'Fn::Sub': '${LogBucket.Arn}/s3/*' },
        Condition: { ArnLike: { 'aws:SourceArn': { 'Fn::GetAtt': ['SiteBucket', 'Arn'] } }, StringEquals: { 'aws:SourceAccount': { Ref: 'AWS::AccountId' } } } },
      { Sid: 'TlsOnly', Effect: 'Deny', Principal: '*', Action: 's3:*', Resource: [{ 'Fn::GetAtt': ['LogBucket', 'Arn'] }, { 'Fn::Sub': '${LogBucket.Arn}/*' }],
        Condition: { Bool: { 'aws:SecureTransport': 'false' } } }
    ] } } },
    SiteBucket: { Type: 'AWS::S3::Bucket', DeletionPolicy: 'Retain', UpdateReplacePolicy: 'Retain', Properties: {
      OwnershipControls: { Rules: [{ ObjectOwnership: 'BucketOwnerEnforced' }] },
      PublicAccessBlockConfiguration: { BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true },
      VersioningConfiguration: { Status: 'Enabled' },
      BucketEncryption: { ServerSideEncryptionConfiguration: [{ ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' }, BucketKeyEnabled: true }] },
      LoggingConfiguration: { DestinationBucketName: { Ref: 'LogBucket' }, LogFilePrefix: 's3/' },
      LifecycleConfiguration: { Rules: [{ Id: 'old-versions', Status: 'Enabled', NoncurrentVersionExpiration: { NoncurrentDays: { Ref: 'NoncurrentVersionDays' } },
        ExpiredObjectDeleteMarker: true, AbortIncompleteMultipartUpload: { DaysAfterInitiation: 7 } }] }
    } },
    SiteBucketPolicy: { Type: 'AWS::S3::BucketPolicy', Properties: { Bucket: { Ref: 'SiteBucket' }, PolicyDocument: { Version: '2012-10-17', Statement: [
      { Sid: 'CloudFrontReadOnly', Effect: 'Allow', Principal: { Service: 'cloudfront.amazonaws.com' }, Action: 's3:GetObject',
        Resource: { 'Fn::Sub': '${SiteBucket.Arn}/*' }, Condition: { StringEquals: { 'AWS:SourceArn': { 'Fn::Sub': 'arn:aws:cloudfront::${AWS::AccountId}:distribution/${Distribution}' } } } },
      /* ListBucket lets S3 answer 404 (not 403) for missing files, so the 403 error page is not needed and WAF blocks stay visible.
         Query strings are not forwarded to the origin, so a viewer cannot request a bucket listing. */
      { Sid: 'CloudFrontList', Effect: 'Allow', Principal: { Service: 'cloudfront.amazonaws.com' }, Action: 's3:ListBucket',
        Resource: { 'Fn::GetAtt': ['SiteBucket', 'Arn'] }, Condition: { StringEquals: { 'AWS:SourceArn': { 'Fn::Sub': 'arn:aws:cloudfront::${AWS::AccountId}:distribution/${Distribution}' } } } },
      { Sid: 'TlsOnly', Effect: 'Deny', Principal: '*', Action: 's3:*', Resource: [{ 'Fn::GetAtt': ['SiteBucket', 'Arn'] }, { 'Fn::Sub': '${SiteBucket.Arn}/*' }],
        Condition: { Bool: { 'aws:SecureTransport': 'false' } } }
    ] } } },
    OriginAccessControl: { Type: 'AWS::CloudFront::OriginAccessControl', Properties: { OriginAccessControlConfig: {
      Name: { 'Fn::Sub': 'justedit-oac-${AWS::StackName}' }, OriginAccessControlOriginType: 's3', SigningBehavior: 'always', SigningProtocol: 'sigv4' } } },
    CacheImmutable: cachePolicy('immutable', 86400, 31536000, 31536000, 'Content-addressed files only: /models/<sha256>/* and model weights.'),
    CacheHonor: cachePolicy('honor', 0, 600, 31536000, 'Follows the Cache-Control that deploy.sh sets on each file.'),
    CacheShort: cachePolicy('short', 0, 60, 60, 'HTML, sw.js, manifests and /studio/*: at most 60 s at the edge (spec S21).'),
    HeadersSite: { Type: 'AWS::CloudFront::ResponseHeadersPolicy', Properties: { ResponseHeadersPolicyConfig: named(site) } },
    HeadersCors: AG ? { Type: 'AWS::CloudFront::ResponseHeadersPolicy', Properties: { ResponseHeadersPolicyConfig: named(cors(site)) } } : undefined,
    HeadersEmbed: AG ? undefined : { Type: 'AWS::CloudFront::ResponseHeadersPolicy', Properties: { ResponseHeadersPolicyConfig: named(embed) } },
    /* Only the agents stack carries the 127.0.0.1 policy; justedit.io /studio/* uses the plain site policy. */
    HeadersStudio: AG ? { Type: 'AWS::CloudFront::ResponseHeadersPolicy', Properties: { ResponseHeadersPolicyConfig: named(studio) } } : undefined,
    ViewerRequestFunction: { Type: 'AWS::CloudFront::Function', Properties: {
      Name: { 'Fn::Sub': 'justedit-viewer-request-${AWS::StackName}' }, AutoPublish: true,
      FunctionConfig: { Comment: 'Directory index, folder redirect, share-target POST', Runtime: 'cloudfront-js-2.0' },
      FunctionCode: read('cloudfront/viewer-request.js').replace(/\r\n/g, '\n') } },
    WebAcl: { Type: 'AWS::WAFv2::WebACL', Condition: 'WafOn', Properties: {
      Name: { 'Fn::Sub': 'justedit-${AWS::StackName}' }, Scope: 'CLOUDFRONT', DefaultAction: { Allow: {} },
      Description: 'JustEdit firewall. New rules start in Count mode.',
      VisibilityConfig: vis(aclMetric), Rules: rules } },
    Distribution: { Type: 'AWS::CloudFront::Distribution', Properties: { DistributionConfig: {
      Enabled: true, Comment: { 'Fn::Sub': 'JustEdit (${DomainName})' }, Aliases: { Ref: 'AlternateDomainNames' },
      HttpVersion: 'http2and3', IPV6Enabled: true, PriceClass: { Ref: 'PriceClass' }, DefaultRootObject: 'index.html',
      WebACLId: { 'Fn::If': ['WafOn', { 'Fn::GetAtt': ['WebAcl', 'Arn'] }, { Ref: 'AWS::NoValue' }] },
      ViewerCertificate: { AcmCertificateArn: { Ref: 'AcmCertificateArn' }, SslSupportMethod: 'sni-only', MinimumProtocolVersion: 'TLSv1.2_2021' },
      Logging: { Bucket: { 'Fn::GetAtt': ['LogBucket', 'RegionalDomainName'] }, Prefix: 'cloudfront/', IncludeCookies: false },
      Origins: [{ Id: 'site', DomainName: { 'Fn::GetAtt': ['SiteBucket', 'RegionalDomainName'] },
        OriginAccessControlId: { Ref: 'OriginAccessControl' }, S3OriginConfig: { OriginAccessIdentity: '' } }],
      DefaultCacheBehavior: behaviour(null, 'CacheHonor', 'HeadersSite', { write: !AG }),
      CacheBehaviors: AG ? [
        behaviour('/models/manifest.json', 'CacheHonor', 'HeadersCors', { noFunction: true }),
        behaviour('/models/*', 'CacheImmutable', 'HeadersCors', { noFunction: true }),
        behaviour('/assets/models/*', 'CacheImmutable', 'HeadersSite', { noFunction: true }),
        behaviour('/assets/fonts/*', 'CacheHonor', 'HeadersSite', { noFunction: true }),
        behaviour('/assets/photos/*', 'CacheHonor', 'HeadersSite', { noFunction: true }),
        behaviour('/assets/img/*', 'CacheHonor', 'HeadersSite', { noFunction: true }),
        behaviour('/assets/*', 'CacheHonor', 'HeadersSite', { noFunction: true }),
        behaviour('/downloads/*', 'CacheHonor', 'HeadersCors', { noFunction: true }),
        behaviour('/sw.js', 'CacheShort', 'HeadersSite', { noFunction: true }),
        behaviour('/manifest*', 'CacheShort', 'HeadersSite', { noFunction: true }),
        behaviour('/studio/*', 'CacheShort', 'HeadersStudio')
      ] : [
        behaviour('/models/*', 'CacheImmutable', 'HeadersSite', { noFunction: true }),
        behaviour('/assets/models/*', 'CacheImmutable', 'HeadersSite', { noFunction: true }),
        behaviour('/assets/fonts/*', 'CacheHonor', 'HeadersSite', { noFunction: true }),
        behaviour('/assets/photos/*', 'CacheHonor', 'HeadersSite', { noFunction: true }),
        behaviour('/assets/img/*', 'CacheHonor', 'HeadersSite', { noFunction: true }),
        behaviour('/assets/*', 'CacheHonor', 'HeadersSite', { noFunction: true }),
        behaviour('/sw.js', 'CacheShort', 'HeadersSite', { noFunction: true }),
        behaviour('/manifest*', 'CacheShort', 'HeadersSite', { noFunction: true }),
        behaviour('/studio/*', 'CacheShort', 'HeadersSite', { write: true }),
        behaviour('/embed/*', 'CacheShort', 'HeadersEmbed')
      ],
      CustomErrorResponses: [
        { ErrorCode: 404, ResponseCode: 404, ResponsePagePath: '/404.html', ErrorCachingMinTTL: 60 },
        { ErrorCode: 500, ErrorCachingMinTTL: 5 }, { ErrorCode: 502, ErrorCachingMinTTL: 5 },
        { ErrorCode: 503, ErrorCachingMinTTL: 5 }, { ErrorCode: 504, ErrorCachingMinTTL: 5 }
      ]
    } } },
    AlarmTopic: { Type: 'AWS::SNS::Topic', Condition: 'HasAlarmEmail', Properties: { Subscription: [{ Protocol: 'email', Endpoint: { Ref: 'AlarmEmail' } }] } },
    Alarm4xx: alarm('4xx', '4xxErrorRate', 'AWS/CloudFront', cfDims, 15, '4xx rate over 15% (scans, broken deploy, or WAF blocking real users).'),
    Alarm5xx: alarm('5xx', '5xxErrorRate', 'AWS/CloudFront', cfDims, 2, '5xx rate over 2% (origin or CloudFront trouble).'),
    AlarmRequests: alarm('requests', 'Requests', 'AWS/CloudFront', cfDims, 3000000, 'Over 3 M requests in 5 minutes: possible flood.', 'Sum'),
    AlarmBytes: alarm('egress', 'BytesDownloaded', 'AWS/CloudFront', cfDims, 200e9, 'Over 200 GB served in 5 minutes: possible download abuse (cost).', 'Sum'),
    AlarmModelsBytes: AG ? alarm('models-egress', 'BytesDownloaded', 'AWS/CloudFront', cfDims, 50e9,
      'Agents distribution served more than 50 GB in 5 minutes (ALL paths, not only /models/; CloudFront has no per-path metric). Most of it is model downloads, which are exempt from the page and flood rules.', 'Sum') : undefined,
    AlarmWafModels: AG ? Object.assign(alarm('waf-models', ifBlock('BlockedRequests', 'CountedRequests'), 'AWS/WAFV2', wafDims('RatePerIpModels'), 100,
      'The /models/ flood backstop matched: one IP fetched models far beyond 50 agents.', 'Sum'), { Condition: 'WafAlarms' }) : undefined,
    AlarmWafRate: Object.assign(alarm('waf-rate', ifBlock('BlockedRequests', 'CountedRequests'), 'AWS/WAFV2', wafDims('RatePerIpPages'), 1000,
      'The page rate rule matched over 1000 requests in 5 min. In Count mode: check whether they are real users before switching to Block.', 'Sum'), { Condition: 'WafAlarms' }),
    AlarmWafBlocked: Object.assign(alarm('waf-blocked', 'BlockedRequests', 'AWS/WAFV2', wafDims('ALL'), 5000,
      'WAF blocked over 5000 requests in 5 min: an attack, or a rule hurting real users.', 'Sum'), { Condition: 'WafAlarms' }),
    CostBudget: AG ? undefined : { Type: 'AWS::Budgets::Budget', Condition: 'HasAlarmEmail', Properties: {
      Budget: { BudgetName: { 'Fn::Sub': 'justedit-${AWS::StackName}' }, BudgetType: 'COST', TimeUnit: 'MONTHLY',
        BudgetLimit: { Amount: { Ref: 'MonthlyBudgetUsd' }, Unit: 'USD' },
        CostFilters: { Service: ['Amazon CloudFront', 'Amazon Simple Storage Service', 'AWS WAF'] } },
      NotificationsWithSubscribers: [
        { Notification: { NotificationType: 'ACTUAL', ComparisonOperator: 'GREATER_THAN', Threshold: 80, ThresholdType: 'PERCENTAGE' }, Subscribers: [{ SubscriptionType: 'EMAIL', Address: { Ref: 'AlarmEmail' } }] },
        { Notification: { NotificationType: 'FORECASTED', ComparisonOperator: 'GREATER_THAN', Threshold: 100, ThresholdType: 'PERCENTAGE' }, Subscribers: [{ SubscriptionType: 'EMAIL', Address: { Ref: 'AlarmEmail' } }] }
      ] } }
  },
  Outputs: {
    BucketName: { Value: { Ref: 'SiteBucket' } },
    DistributionId: { Value: { Ref: 'Distribution' } },
    DistributionDomain: { Value: { 'Fn::GetAtt': ['Distribution', 'DomainName'] }, Description: 'Point DNS (alias/CNAME) for every alternate domain here.' },
    LogBucketName: { Value: { Ref: 'LogBucket' } },
    WebAclArn: { Condition: 'WafOn', Value: { 'Fn::GetAtt': ['WebAcl', 'Arn'] } }
  }
};

/* Drop the resources and parameters this target does not use. */
[t.Parameters, t.Resources].forEach((o) => Object.keys(o).forEach((k) => { if (o[k] === undefined) delete o[k]; }));
return t;
}

const FILES = { site: 'justedit.json', agents: 'justedit-agents.json' };
const build = (target) => JSON.stringify(make(target || 'site'), null, 2) + '\n';
module.exports = { build, FILES, LIMITS, AGENT_LIMITS };
if (require.main === module) {
  Object.keys(FILES).forEach((k) => {
    const out = build(k);
    const dest = path.join(DIR, 'cloudformation', FILES[k]);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, out);
    console.log('Wrote ' + path.relative(process.cwd(), dest) + ' (' + out.length + ' bytes)');
  });
}
