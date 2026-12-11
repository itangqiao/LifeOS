import {readWorkspace,mutateWorkspace,WorkspaceUnavailable,OperationReuse,WorkspaceCommitUncertain} from './repository.ts';
import {validateMutation,InvalidWorkspace,limits} from '../core/model.ts';
import {webdeckEmbedParent,webdeckOrigin} from '../../../src/modules/webdeck-entry.ts';
const authMethods=[['sign-in/email','POST'],['sign-out','POST'],['get-session','GET']];
const etag=rev=>'"wd-'+rev+'"';
function headers(res){res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cross-Origin-Resource-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');}
function json(res,status,data,extra={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8',...extra});res.end(JSON.stringify(data));}
class HttpError extends Error{constructor(status,code){super(code);this.status=status;}}
async function readBody(req,max){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))throw new HttpError(415,'json_required');
 const declared=req.headers['content-length'];if(declared&&(!/^\d+$/.test(declared)||Number(declared)>max))throw new HttpError(413,'payload_too_large');
 const chunks=[];let n=0;for await(const c of req){n+=c.length;if(n>max)throw new HttpError(413,'payload_too_large');chunks.push(c);}
 return Buffer.concat(chunks).toString('utf8');
}
function authHeaders(req,origin){
 const h=new Headers();
 for(const key of ['cookie','content-type','origin','user-agent','accept']){const value=req.headers[key];if(typeof value==='string')h.set(key,value);}
 // Never trust client-supplied forwarded/real-IP headers.
 h.set('x-real-ip',req.socket.remoteAddress||'127.0.0.1');h.set('host',new URL(origin).host);return h;
}
export function createWebDeckHandler({baseURL,auth,db,assets,embedParentOrigin,hostActivation,nativeHost=false}){
 const origin=webdeckOrigin(baseURL);if(!origin)throw Error('WebDeck requires a fixed HTTPS origin');
 const host=new URL(origin).host;
 const parent=webdeckEmbedParent(origin,embedParentOrigin);
 if(embedParentOrigin&&!parent)throw Error('invalid WebDeck embed parent');
 if(nativeHost&&(typeof hostActivation!=='function'||embedParentOrigin))throw Error('native host requires activation and no embed origin');
 if(!nativeHost&&hostActivation&&(typeof hostActivation!=='function'||!parent))throw Error('host activation requires an exact embed parent');
 const authPrefix=nativeHost?'/api/webdeck/auth/':'/api/auth/';
 const authRoutes=new Map(authMethods.map(([path,method])=>[authPrefix+path,method]));
 const assertActive=async()=>{if(hostActivation&&!await hostActivation())throw new HttpError(403,'plugin_inactive');};
 return async(req,res)=>{
  headers(res);
  try{
   if(!req.socket.encrypted||req.headers.host!==host)throw new HttpError(403,'invalid_host_or_transport');
   if(req.headers.origin!==undefined&&req.headers.origin!==origin)throw new HttpError(403,'invalid_origin');
   const site=req.headers['sec-fetch-site'];
   if(site==='cross-site'||(nativeHost&&site!==undefined&&site!=='same-origin'&&site!=='none'))throw new HttpError(403,'cross_site');
   const target=req.url||'/';if(!target.startsWith('/')||target.startsWith('//')||target.includes('\\'))throw new HttpError(400,'invalid_path');
   const url=new URL(target,origin);const path=url.pathname,method=req.method;
   if(url.search||url.hash)throw new HttpError(400,'unexpected_query');
   if(method==='POST'&&req.headers.origin!==origin)throw new HttpError(403,'origin_required');
   // The production child is a plugin-owned transport, not a second application.
   // Read the authoritative activation snapshot for every request; no cached enable grant.
   if(hostActivation){
    await assertActive();
    if(path==='/')throw new HttpError(403,'lifeos_host_required');
   }
   if(nativeHost&&path==='/api/webdeck/native-status'){
    if(method!=='GET')throw new HttpError(405,'method_not_allowed');
    return json(res,200,{mode:'native-host'});
   }
   if(nativeHost&&path==='/api/webdeck/license'){
    if(method!=='GET')throw new HttpError(405,'method_not_allowed');
    const asset=assets?.get('/licenses/homarr-grid.txt');if(!asset)throw new HttpError(404,'not_found');
    res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});res.end(asset.body);return;
   }
   if(nativeHost&&!authRoutes.has(path)&&path!=='/api/webdeck/workspace'&&path!=='/api/webdeck/mutations')throw new HttpError(404,'not_found');
   if(path==='/embed'){
    if(!parent||method!=='GET'||req.headers['sec-fetch-dest']!=='iframe'||req.headers['sec-fetch-site']!=='same-site'||!assets?.has('/'))throw new HttpError(403,'embed_denied');
    const asset=assets.get('/');
    // Only the explicitly opted-in document can be framed. Its API and normal entry retain default headers.
    res.removeHeader('X-Frame-Options');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self' https://www.google.com; base-uri 'none'; frame-ancestors "+parent);
    res.writeHead(200,{'Content-Type':asset.type});res.end(asset.body);return;
   }
   if(assets?.has(path)){
    if(method!=='GET')throw new HttpError(405,'method_not_allowed');
    const asset=assets.get(path);
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self' https://www.google.com; base-uri 'none'; frame-ancestors 'none'");
    res.writeHead(200,{'Content-Type':asset.type});res.end(asset.body);return;
   }
   if(authRoutes.has(path)){
    if(method!==authRoutes.get(path))throw new HttpError(405,'method_not_allowed');
    const body=method==='POST'?await readBody(req,16384):undefined;
    await assertActive(); // the plugin may have been disabled while receiving the request body
    const result=await auth.handler(new Request(origin+path,{method,headers:authHeaders(req,origin),body}));
    // Preserve distinct Set-Cookie values. No redirects or foreign response headers.
    for(const name of ['content-type','retry-after']){const v=result.headers.get(name);if(v)res.setHeader(name,v);}
    const cookies=result.headers.getSetCookie();if(cookies.length)res.setHeader('Set-Cookie',cookies);
    res.statusCode=result.status;res.end(Buffer.from(await result.arrayBuffer()));return;
   }
   if(path!=='/api/webdeck/workspace'&&path!=='/api/webdeck/mutations')throw new HttpError(404,'not_found');
   if(method!==(path.endsWith('workspace')?'GET':'POST'))throw new HttpError(405,'method_not_allowed');
   const session=await auth.api.getSession({headers:authHeaders(req,origin),query:{disableCookieCache:true}});
   if(!session?.user?.id)throw new HttpError(401,'authentication_required');
   const owner=session.user.id;
   if(method==='GET'){
    await assertActive(); // session verification may have yielded to a disable/uninstall
    const data=await readWorkspace(db,owner),tag=etag(data.revision);
    if(req.headers['if-none-match']===tag){res.writeHead(304,{ETag:tag});res.end();return;}
    json(res,200,data,{ETag:tag});return;
   }
   let input;try{input=JSON.parse(await readBody(req,limits.bytes+4096));}catch(e){if(e instanceof HttpError)throw e;throw new HttpError(400,'invalid_json');}
   const mutation=validateMutation(input);
   if(req.headers['if-match']!==etag(mutation.baseRevision))throw new HttpError(412,'revision_precondition_required');
   await assertActive(); // after authentication and full validation; never trust the initial enable snapshot alone
   const result=await mutateWorkspace(db,owner,mutation);
   json(res,result.status==='conflict'?409:200,result,{ETag:etag(result.revision)});
  }catch(e){
   if(res.headersSent){res.destroy();return;}
   if(e instanceof HttpError){json(res,e.status,{error:e.message});return;}
   if(e instanceof InvalidWorkspace){json(res,422,{error:'invalid_workspace'});return;}
   if(e instanceof WorkspaceUnavailable){json(res,403,{error:'workspace_not_provisioned'});return;}
   if(e instanceof OperationReuse){json(res,409,{error:'operation_id_reused'});return;}
   if(e instanceof WorkspaceCommitUncertain){json(res,503,{error:'commit_uncertain_retry_same_operation'});return;}
   json(res,503,{error:'service_unavailable'});
  }
 };
}
