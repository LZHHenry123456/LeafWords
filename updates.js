const sources={gitee:'Gitee(推荐)',github:'Github（国内网络访问可能不稳定或无法访问）'};
const repositories={gitee:'LZHHenry/LeafWords',github:'LZHHenry123456/LeafWords'};
function checkUpdate(){
    popup('检查更新',`<p>当前版本 1.3.1</p>${Object.keys(sources).map(key=>`<button style="white-space:normal;height:auto;min-height:46px" class="${key==='gitee'?'primary':'ghost'} full spaced" onclick="queryRelease('${key}')">${sources[key]}</button>`).join('')}<div id="releaseStatus" aria-live="polite"></div>
    <details class="spaced" ${Object.keys(sources).some(key=>!(state.repos?.[key]||repositories[key]))?'open':''}><summary>配置发布仓库</summary><p class="hint">请填写可信的官方仓库，格式为 用户名/项目名。</p>${Object.keys(sources).map(key=>`<label>${key}<input class="full spaced" id="repo-${key}" placeholder="用户名/LeafWords" value="${esc(state.repos?.[key]||repositories[key])}"></label>`).join('')}</details>`,'关闭');
}
let updateSequence=0;
async function queryRelease(source){
    const host=source+'.com',panel=$('releaseStatus'),request=++updateSequence;
    const repo=$('repo-'+source).value.trim().replace('https://'+host+'/','').replace(/\/$/,'').replace(/\.git$/,'');
    if(!/^[a-z0-9][\w.-]*\/[a-z0-9][\w.-]*$/i.test(repo)){panel.textContent='请先设置 '+source+' 仓库地址。';return}
    state.repos??={};state.repos[source]=repo;save();
    const root='https://'+host+'/'+repo,api=source==='github'?'https://api.github.com/repos/':'https://gitee.com/api/v5/repos/';
    const link=(address,label)=>`<p><a style="color:#186345;overflow-wrap:anywhere" href="${esc(address)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a></p>`;
    panel.textContent='正在检查 '+repo+' …';
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
    try{
        const response=await fetch(api+repo+'/releases/latest',{signal:controller.signal,cache:'no-store',credentials:'omit'});
        if(!response.ok)throw Error();
        const data=await response.json(),tag=String(data.tag_name||'');
        if(!/^v?\d+\.\d+\.\d+$/.test(tag))throw Error();
        const links=[];
        for(const asset of data.assets||[]){
            if(!asset.browser_download_url)continue;
            const url=new URL(asset.browser_download_url,root);
            if(!url.href.toLowerCase().startsWith((root+'/releases/download/'+tag+'/').toLowerCase())||!/[.](apk|exe|msi|ipa|html)$/i.test(url.pathname))continue;
            links.push(link(url.href,asset.name||url.pathname.split('/').pop()));
        }
        if(request===updateSequence)panel.innerHTML=`<p>${tag.replace(/^v/,'').localeCompare('1.3.1','en',{numeric:true})>0?'发现新版本':'仓库版本'} · ${esc(tag)}</p>${links.join('')}${link(root+'/releases/tag/'+tag,'查看该版本全部文件')}`;
    }catch{if(request===updateSequence)panel.innerHTML='无法获取版本，请切换来源或访问发行页。'+link(root+'/releases','打开发行页')}
    finally{clearTimeout(timer)}
}
