window.leafResources=(()=>{
    const pending=new Map();
    function load(path){
        if(!pending.has(path)){
            const task=new Promise((resolve,reject)=>{
                const script=document.createElement('script');
                script.src=path;
                script.onload=()=>{script.remove();resolve()};
                script.onerror=()=>{script.remove();reject(new Error('本地资源读取失败：'+path))};
                document.head.appendChild(script);
            });
            pending.set(path,task.catch(error=>{pending.delete(path);throw error}));
        }
        return pending.get(path);
    }
    return {
        photo:id=>'photos/'+id+'.jpg',
        ocr:()=>load('reader.js'),
        async voice(index){
            if(!clips[index])await load('voices/'+Math.floor(index/24)+'.js');
            if(!clips[index])throw new Error('录音不存在');
        }
    };
})();
