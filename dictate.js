function collectAnswer(skip=false){
    if(!session||session.phase!=='write'||session.locked)return;
    session.locked=true;
    session.answers??=[];
    session.answers.push(skip?'':$('answer')?.value.trim()||'');
    if(session.index+1<session.ids.length)return advance();
    stop();session.phase='confirm';session.deadline=0;
    const paper=session.kind==='paper';
    main.innerHTML=`<div class="box"><section class="card"><div class="row"><h2>核对整组 · ${session.ids.length} 题</h2><button class="mini" onclick="go(activePage)">退出</button></div>
        ${paper?photoTools():''}<p class="hint">${paper?'顺序不限，每格填一个答案。交卷时每项只匹配一次。':'请核对题号和拼写，交卷后才显示答案。'}空题按未答处理。</p>
        <div id="sheets">${session.answers.map((answer,index)=>`<label class="row line">${index+1}. <input aria-label="第${index+1}题" class="aioutput" id="sheet${index}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${esc(answer)}" placeholder="${paper?'识别或手动录入':'未作答'}"></label>`).join('')}</div>
        <div class="actions"><button id="grade" class="primary" onclick="gradeSheet()">交卷并批改</button>${paper?'<button class="ghost" onclick="selfCheck()">对照纸张自评</button>':''}</div><p class="fine" id="disclaimer"></p></section></div>`;
    scrollTo(0,0);
}
function selfCheck(){
    if(session?.phase!=='confirm')return;
    stop();session.phase='self';
    main.innerHTML=`<div class="box"><section class="card"><h2>整组自评</h2><p class="hint">请勾选纸上写对的题目。</p>${session.ids.map((id,index)=>`<label class="row line"><span>${index+1}. ${esc(words[id].en)} · ${esc(words[id].cn)}</span><input type="checkbox" id="right${index}"></label>`).join('')}<button class="primary full spaced" onclick="gradeSheet()">确认自评</button></section></div>`;
    scrollTo(0,0);
}
function gradeSheet(){
    if(!session||!['confirm','self'].includes(session.phase)||$('grade')?.disabled)return;
    const self=session.phase==='self';
    if(!self&&session.reviewPhoto){
        const empty=Array.from(document.querySelectorAll('#sheets input')).filter(field=>!field.value.trim()).length;
        const snapshot=JSON.stringify(Array.from(document.querySelectorAll('#sheets input'),field=>field.value));
        if(session.confirmedSheet!==snapshot){
            session.confirmedSheet=snapshot;
            $('disclaimer').textContent=(empty?`还有 ${empty} 个空格，交卷后会按未答计错。`:'请核对识别出的拼写。')+ocrNotice;
            $('grade').textContent='已核对，确认交卷';return;
        }
    }
    stop();session.phase='graded';
    const paper=!self&&session.kind==='paper'?alignPaper(Array.from(document.querySelectorAll('#sheets input'),field=>field.value.trim())):null;
    const rows=session.ids.map((id,index)=>{
        const word=words[id],value=self?'':paper?paper[index]:$('sheet'+index).value.trim();
        const correct=self?$('right'+index).checked:isSpellingCorrect(value,word);
        if(!correct){fail(id);session.missed.push(id)}
        else if(session.kind==='recall')pass(id,true);
        else mark(id);
        return `<div class="feedback ${correct?'yes':'no'}"><b>${index+1}. ${correct?'正确':'错误'}${self?'':' · '+esc(value||'未作答')}</b><div>${esc(word.en)} · ${esc(word.cn)} ${audioButton(id)}</div></div>`;
    });
    save();chime(!session.missed.length);
    main.innerHTML=`<div class="box"><section class="card" id="result"><h2>听写结果 · 正确 ${rows.length-session.missed.length} / ${rows.length}</h2><p class="hint">${session.missed.length?'错题已收入错题本。':'全部正确！'}</p>${rows.join('')}<div class="actions">${session.missed.length?'<button class="soft" onclick="retrySheet()">重练错题</button>':''}<button class="primary" onclick="go('home')">返回首页</button></div>${session.ocr&&!self?`<p class="fine">${ocrNotice}</p>`:''}</section></div>`;
    scrollTo(0,0);
}
function retrySheet(){begin(session.kind==='recall'?'spell':session.kind,session.missed.map(id=>words[id]))}
