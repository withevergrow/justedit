// CloudFront Function (runtime cloudfront-js-2.0), viewer-request event, attached to the default behavior.
// 1. Directory indexes: /studio/ -> /studio/index.html (S3 REST origins do not do this themselves).
// 2. Folder without a slash: /studio -> 301 /studio/ (keeps the query string), so relative links work.
// 3. Share target before the app is installed: the Android share sheet POSTs to /studio/?share-target=1
//    (or /pdf-studio/?share-target=1 for JustEdit PDF Studio).
//    Once installed, the service worker answers that POST on the device and nothing reaches CloudFront.
//    If it does reach us (worker not running yet), send people to the studio instead of an S3 error.
//    This only runs if the behavior allows POST; see docs/DEPLOY.md.
// 4. www.justedit.io -> 301 https://justedit.io with the same path and query: one address for search engines and links.
function query(req) {
  var qs = [];
  var q = req.querystring || {};
  for (var key in q) {
    var v = q[key];
    if (v.multiValue) { for (var i = 0; i < v.multiValue.length; i++) qs.push(key + (v.multiValue[i].value ? '=' + v.multiValue[i].value : '')); }
    else qs.push(key + (v.value ? '=' + v.value : ''));
  }
  return qs.length ? '?' + qs.join('&') : '';
}
function handler(event) {
  var req = event.request;
  var uri = req.uri;

  var host = req.headers.host ? req.headers.host.value.toLowerCase() : '';
  if (host === 'www.justedit.io' && (req.method === 'GET' || req.method === 'HEAD')) {
    /* One leading slash, so the path can never name another host. */
    return { statusCode: 301, statusDescription: 'Moved Permanently', headers: { location: { value: 'https://justedit.io' + uri.replace(/^[\/\\]+/, '/') + query(req) }, 'cache-control': { value: 'public, max-age=86400' } } };
  }

  if (req.method === 'POST') {
    if (uri === '/studio/' || uri === '/studio/index.html') {
      return { statusCode: 303, statusDescription: 'See Other', headers: { location: { value: '/studio/?shared=failed' }, 'cache-control': { value: 'no-store' } } };
    }
    /* The PDF Studio installed on its own (JustEdit PDF Studio) is a share target for PDFs too (docs/INSTALL.md). */
    if (uri === '/pdf-studio/' || uri === '/pdf-studio/index.html') {
      return { statusCode: 303, statusDescription: 'See Other', headers: { location: { value: '/pdf-studio/?shared=failed' }, 'cache-control': { value: 'no-store' } } };
    }
    return { statusCode: 405, statusDescription: 'Method Not Allowed', headers: { allow: { value: 'GET, HEAD' } } };
  }
  /* PUT, PATCH, DELETE never reach S3 (the bucket policy would refuse them anyway). OPTIONS is answered by CloudFront. */
  if (req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
    return { statusCode: 405, statusDescription: 'Method Not Allowed', headers: { allow: { value: 'GET, HEAD' } } };
  }

  if (uri.charAt(uri.length - 1) === '/') {
    req.uri = uri + 'index.html';
    return req;
  }

  var last = uri.substring(uri.lastIndexOf('/') + 1);
  if (last.indexOf('.') === -1) {
    var qs = [];
    var q = req.querystring || {};
    for (var key in q) {
      var v = q[key];
      if (v.multiValue) { for (var i = 0; i < v.multiValue.length; i++) qs.push(key + (v.multiValue[i].value ? '=' + v.multiValue[i].value : '')); }
      else qs.push(key + (v.value ? '=' + v.value : ''));
    }
    /* One leading slash: "//other.example/x" in Location would send the visitor to another site. */
    return { statusCode: 301, statusDescription: 'Moved Permanently', headers: { location: { value: uri.replace(/^[\/\\]+/, '/') + '/' + (qs.length ? '?' + qs.join('&') : '') } } };
  }
  return req;
}
