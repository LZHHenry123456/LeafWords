const updateVersion='1.4.3';
const publishers={gitee:'Gitee（推荐）',github:'GitHub（国内网络访问可能不稳定或无法访问）'};
const repositories={gitee:'LZHHenry/LeafWords',github:'LZHHenry123456/LeafWords'};
const packageLabels={ipa:'iPhone / iPad · IPA',apk:'Android · APK',msi:'Windows 安装版 · MSI',exe:'Windows 便携版 · EXE',html:'浏览器离线版 · HTML'};
function devicePackage(agent=navigator.userAgent,touch=navigator.maxTouchPoints){
    if(/iPhone|iPad|iPod/i.test(agent)||(/Macintosh/i.test(agent)&&touch>1))return 'ipa';
    if(/Android/i.test(agent))return 'apk';
    if(/Windows/i.test(agent))return /LeafPortable/.test(agent)?'exe':'msi';
    return 'html';
}
let updateRequest;
function checkUpdate(){
    if(state.repos){delete state.repos;save()}
    const selected=state.publisher==='github'?'github':'gitee';
    popup('检查更新',`<p class="hint">当前版本 v${updateVersion} · ${packageLabels[devicePackage()]}</p>
        <div id="releaseStatus" aria-live="polite"></div>
        <details id="morePackages" class="spaced" hidden><summary>更多</summary><div id="packageLinks"></div></details>
        <details class="spaced" id="publisherPanel"><summary>发布源</summary>
        ${Object.entries(publishers).map(([key,label])=>`<button type="button" style="height:auto;min-height:46px;white-space:normal" id="publisher-${key}" class="full spaced ${key===selected?'primary':'ghost'}" aria-pressed="${key===selected}" onclick="choosePublisher('${key}')">${label}</button>`).join('')}</details>`,'关闭');
    return queryRelease(selected,true);
}
function choosePublisher(key){
    if(!Object.keys(publishers).includes(key))return;
    state.publisher=key;save();
    for(const source of Object.keys(publishers)){
        const button=$('publisher-'+source);
        button.className='full spaced '+(source===key?'primary':'ghost');button.setAttribute('aria-pressed',String(source===key));
    }
    $('publisherPanel').open=false;
    return queryRelease(key);
}
async function fetchRelease(key,signal){
    const repo=repositories[key],root='https://'+key+'.com/'+repo;
    const api=key==='github'?'https://api.github.com/repos/':'https://gitee.com/api/v5/repos/';
    const response=await fetch(api+repo+'/releases/latest',{signal,cache:'no-store',credentials:'omit',redirect:'error'});
    if(!response.ok)throw Error('network');
    const data=await response.json(),tag=String(data.tag_name||'');
    if(!/^v\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(tag)||data.draft||data.prerelease||!Array.isArray(data.assets))throw Error('release');
    const names={ipa:`LeafWords-${tag.slice(1)}.ipa`,apk:'LeafWords.apk',exe:'LeafWords.exe',msi:'LeafWords-Setup.msi',html:'LeafWords.html'};
    const prefix=root+'/releases/download/'+tag+'/',links={};
    for(const [kind,name] of Object.entries(names)){
        const asset=data.assets.find(item=>item.name===name&&typeof item.browser_download_url==='string'&&item.browser_download_url.toLowerCase()===(prefix+name).toLowerCase());
        if(asset)links[kind]=asset.browser_download_url;
    }
    return {tag,links,root};
}
function updateLink(address,label,id=''){
    return `<p><a ${id?'id="'+id+'"':''} href="${esc(address)}" style="color:#186345;overflow-wrap:anywhere" target="_blank" rel="noopener noreferrer">${esc(label)}</a></p>`;
}
async function queryRelease(key,allowFallback=false){
    if(!Object.keys(publishers).includes(key))return;
    const panel=$('releaseStatus'),more=$('morePackages'),kind=devicePackage();
    updateRequest?.abort();const request=new AbortController();updateRequest=request;
    const active=()=>request===updateRequest&&modal.open&&panel===$('releaseStatus');
    more.hidden=true;more.open=false;$('packageLinks').replaceChildren();
    panel.textContent=`正在通过 ${key==='gitee'?'Gitee':'GitHub'} 检查更新…`;
    const timer=setTimeout(()=>request.abort(),9000);
    let release;
    try{release=await fetchRelease(key,request.signal)}
    catch{
        if(!active())return;
        if(allowFallback)return queryRelease(key==='gitee'?'github':'gitee');
        panel.innerHTML=`<p>暂时无法检查更新，请检查网络或切换发布源。</p><button class="soft" onclick="checkUpdateRetry()">重试</button>`;
        return;
    }finally{clearTimeout(timer)}
    if(!active())return;
    const {tag,links,root}=release,newer=tag.slice(1).localeCompare(updateVersion,'en',{numeric:true})>0;
    panel.innerHTML=`<h3>${newer?'发现新版本 '+tag:'当前已是最新版本'}</h3><p class="hint">${key==='gitee'?'Gitee':'GitHub'} · ${tag}</p>`;
    $('packageLinks').innerHTML=Object.entries(links).map(([type,url])=>updateLink(url,packageLabels[type])).join('')+updateLink(root+'/releases/tag/'+tag,'查看完整发行说明');
    more.hidden=false;
    if(!newer)return;
    if(!links[kind]){panel.insertAdjacentHTML('beforeend','<p>适配本机的文件暂未发布，请稍后重试或切换发布源。</p>');return}
    const note=kind==='ipa'?'下载后需自行签名安装。':kind==='html'?'保存后打开新版 HTML。':'下载后请按系统提示安装或打开。';
    panel.insertAdjacentHTML('beforeend',`<p>正在请求下载 ${packageLabels[kind]}。${note}</p>`+updateLink(links[kind],'未开始下载？点此手动下载','deviceDownload'));
    $('deviceDownload').click();
}
function checkUpdateRetry(){return queryRelease(state.publisher==='github'?'github':'gitee',true)}
