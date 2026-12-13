import type {NextRequest} from 'next/server';

type Method = 'GET' | 'POST' | 'DELETE';
type Handler<C extends unknown[]> = (request:NextRequest,...context:C)=>Promise<Response>;

// Only trusted host code supplies a loader. Never dispatch by URL, request field
// or manifest string. Next also sends implicit HEAD requests to GET handlers.
export function bindPluginJson<C extends unknown[]>(method:Method, load:()=>Promise<Handler<C>>):Handler<C> {
  return async (request,...context)=>{
    if(request.method!==method && !(method==='GET' && request.method==='HEAD'))
      return new Response(null,{status:405});
    const handler=await load();
    const result=await handler(request,...context);
    // Only JSON may cross this boundary. Never forward redirects, middleware
    // instructions, cookies or other plugin-controlled response headers.
    const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
    if((result.status>=300 && result.status<400) ||
       result.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'){
      await result.body?.cancel().catch(()=>{});
      return Response.json({error:'Invalid plugin response'},{status:502,headers});
    }
    return new Response(result.body,{status:result.status,headers:{...headers,'Content-Type':'application/json'}});
  };
}

// Compatibility bindings. These literal imports still require first-party
// plugin source at build time; no uploaded module is loaded into the host.
const notes=()=>import('@/plugins/knowledge-reading/server/notes-http');
const transcribe=()=>import('@/plugins/knowledge-reading/server/transcribe-http');
const task=()=>import('@/plugins/knowledge-reading/server/transcribe-task-http');
export const pluginHttp={
  notes:{
    GET:bindPluginJson('GET',async()=>(await notes()).GET),
    POST:bindPluginJson('POST',async()=>(await notes()).POST),
  },
  transcribe:{
    GET:bindPluginJson('GET',async()=>(await transcribe()).GET),
    POST:bindPluginJson('POST',async()=>(await transcribe()).POST),
  },
  task:{
    GET:bindPluginJson('GET',async()=>(await task()).GET),
    DELETE:bindPluginJson('DELETE',async()=>(await task()).DELETE),
    POST:bindPluginJson('POST',async()=>(await task()).POST),
  },
} as const;
