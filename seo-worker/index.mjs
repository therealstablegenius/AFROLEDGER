// Public routes only. Never intercept authentication, member pages, or existing robots/sitemaps.
const origin = "https://afroledger.org";
const path = "/economic-restoration";
const sitemapPath = "/sitemap-economic-restoration.xml";
const sitemap = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+origin+path+'</loc><lastmod>2026-12-13</lastmod></url></urlset>';
export default {async fetch(request,env) {
 const u=new URL(request.url);
 if (![path,path+"/",sitemapPath].includes(u.pathname)) return new Response("Not found",{status:404,headers:{"X-Robots-Tag":"noindex"}});
 if (!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405,headers:{Allow:"GET, HEAD"}});
 if (u.pathname===path+"/") return Response.redirect(origin+path,301);
 const headers=new Headers({"Cache-Control":"public, max-age=300, s-maxage=3600","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin","X-Frame-Options":"DENY","X-Robots-Tag":u.hostname==="afroledger.org"?"index, follow":"noindex, follow"});
 if (u.pathname===sitemapPath){headers.set("Content-Type","application/xml; charset=utf-8");return new Response(request.method==="HEAD"?null:sitemap,{headers});}
 const asset=await env.ASSETS.fetch(new Request("https://assets.invalid/economic-restoration.html",{method:"GET"}));
 if(!asset.ok)return new Response("Page temporarily unavailable",{status:503,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
 headers.set("Content-Type","text/html; charset=utf-8");
 return new Response(request.method==="HEAD"?null:asset.body,{headers});
}};
