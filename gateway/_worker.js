// Keep all UI and API requests on one origin. The Worker owns its assets and D1.
export default {
 async fetch(request,env){
 const url=new URL(request.url)
 if(!['waypilot.dongtao.cloud','waypilot-ai-e4ba83a.pages.dev'].includes(url.hostname))return new Response('Production host required',{status:404})
 return env.WAYPILOT.fetch(request)
 }
}
