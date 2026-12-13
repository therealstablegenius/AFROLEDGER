import html from './dist/page.mjs';
// Dedicated public routes. No member data, external fetches or asset binding.
const origin = "https://afroledger.org";
const path = "/economic-restoration";
const sitemapPath = "/sitemap-economic-restoration.xml";
const sitemap = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+origin+path+'</loc><lastmod>2026-12-13</lastmod></url></urlset>';
export default {async fetch(request) {
 const u=new URL(request.url);
 if (![path,path+"/",sitemapPath].includes(u.pathname)) return new Response("Not found",{status:404,headers:{"X-Robots-Tag":"noindex"}});
 if (!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405,headers:{Allow:"GET, HEAD"}});
 if (u.pathname===path+"/") return Response.redirect(origin+path,301);
 const headers=new Headers({"Cache-Control":"public, max-age=300, s-maxage=3600","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin","X-Frame-Options":"DENY","X-Robots-Tag":u.hostname==="afroledger.org"?"index, follow":"noindex, follow"});
 const isSitemap=u.pathname===sitemapPath;
 headers.set("Content-Type",isSitemap?"application/xml; charset=utf-8":"text/html; charset=utf-8");
 return new Response(request.method==="HEAD"?null:isSitemap?sitemap:html,{status:200,headers});
}};
