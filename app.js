'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const money = new Intl.NumberFormat('en-IN', {style:'currency',currency:'INR',minimumFractionDigits:2,maximumFractionDigits:2});
  const fmt = n => money.format(n);
  const short = n => n >= 1e7 ? '₹'+(n/1e7).toFixed(2)+'Cr' : n>=1e5 ? '₹'+(n/1e5).toFixed(2)+'L' : '₹'+Math.round(n).toLocaleString('en-IN');
  const fields = ['amount','rate','tenure'];
  let unit = 'years', schedule = [], last = null;
  const input = k => $(k+'-input'), range = k => $(k+'-range');
  const setText = (id,value) => { $(id).textContent = value; };
  input('amount').step = '1';
  range('amount').min = '10000'; range('amount').step = '1000';
  range('amount').parentElement.querySelector('.range-labels span').textContent = '₹10,000';
  input('rate').step = 'any';
  input('tenure').step = 'any';
  function configTenure() {
    const years = unit==='years';
    input('tenure').min = years ? String(1/12) : '1';
    input('tenure').max = years ? '30' : '360';
    range('tenure').min = years ? '1' : '1';
    range('tenure').max = '360';
    range('tenure').step = '1';
    setText('tenure-suffix',unit);
    setText('tenure-min-label',years?'1 month':'1 month');
    setText('tenure-max-label',years?'30 years':'360 months');
    document.querySelectorAll('.unit-button').forEach(b => {
      b.classList.toggle('is-selected',b.dataset.unit===unit);
      b.setAttribute('aria-pressed',String(b.dataset.unit===unit));
    });
  }
  function number(k){return input(k).value.trim()==='' ? NaN : Number(input(k).value);}
  function parseMonths() {
    const value=number('tenure');
    return unit==='years' ? Math.round(value*12) : value;
  }
  function validation() {
    const p=number('amount'), rate=number('rate'), raw=number('tenure'), n=parseMonths();
    const errors={
      amount: !Number.isFinite(p)||p<10000||p>50000000 ? 'Enter an amount from ₹10,000 to ₹5 crore.' : '',
      rate: !Number.isFinite(rate)||rate<0||rate>30 ? 'Enter an annual rate between 0% and 30%.' : '',
      tenure: !Number.isFinite(raw)||raw<(unit==='years'?1/12-0.00001:1)||raw>(unit==='years'?30:360)||!Number.isInteger(n)||n<1||n>360 ? 'Enter a tenure from 1 to 360 months.' : ''
    };
    for (const k of fields) {
      setText(k+'-error',errors[k]); input(k).setAttribute('aria-invalid',String(!!errors[k]));
    }
    return Object.values(errors).some(Boolean) ? null : {p,rate,n};
  }
  function calculate(p,rate,n) {
    const r=rate/1200;
    const emi=r===0?p/n:p*r/(-Math.expm1(-n*Math.log1p(r)));
    let balance=p, total=0, interestTotal=0;
    const rows=[];
    for(let m=1;m<=n;m++){
      const interest=balance*r;
      const principal=m===n?balance:Math.min(balance,emi-interest);
      const payment=principal+interest;
      balance=Math.max(0,balance-principal);
      rows.push({m,payment,principal,interest,balance});
      total+=payment; interestTotal+=interest;
    }
    return {emi,total,interestTotal,rows};
  }
  function canvas(id) {
    const el=$(id), ctx=el.getContext('2d');
    const rect=el.getBoundingClientRect();
    if(!rect.width||!rect.height)return null;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    el.width=Math.round(rect.width*dpr); el.height=Math.round(rect.height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    return {ctx,w:rect.width,h:rect.height};
  }
  function charts(){
    if(!last)return;
    const {p,n,total,interestTotal}=last;
    const donut=canvas('breakdown-chart');
    if(donut){
      const {ctx,w,h}=donut, radius=Math.min(w,h)*.4, stroke=Math.min(w,h)*.15;
      let a=-Math.PI/2;
      ctx.lineWidth=stroke;
      for(const [value,color] of [[p,'#183f60'],[interestTotal,'#30a69a']]){
        const end=a+2*Math.PI*value/total;
        if(value>0){ctx.beginPath();ctx.strokeStyle=color;ctx.arc(w/2,h/2,radius-stroke/2,a,end);ctx.stroke();}
        a=end;
      }
    }
    const line=canvas('balance-chart');
    if(line){
      const {ctx,w,h}=line, left=70,right=18,top=18,bottom=32;
      const plotW=Math.max(1,w-left-right),plotH=Math.max(1,h-top-bottom);
      const points=[{m:0,balance:p},...schedule.filter(x=>x.m%12===0||x.m===n)];
      const x=m=>left+plotW*m/n, y=b=>top+plotH*(1-b/p);
      ctx.font='11px system-ui';ctx.textAlign='right';ctx.textBaseline='middle';
      for(let j=0;j<=4;j++){
        const val=p*(1-j/4), yy=top+plotH*j/4;
        ctx.strokeStyle='#e1e9ef';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(w-right,yy);ctx.stroke();
        ctx.fillStyle='#5d7080';ctx.fillText(short(val),left-8,yy);
      }
      ctx.beginPath();ctx.moveTo(x(0),y(0));points.forEach(pt=>ctx.lineTo(x(pt.m),y(pt.balance)));ctx.lineTo(x(n),y(0));ctx.closePath();
      const grad=ctx.createLinearGradient(0,top,0,top+plotH);grad.addColorStop(0,'rgba(48,166,154,.30)');grad.addColorStop(1,'rgba(48,166,154,.02)');ctx.fillStyle=grad;ctx.fill();
      ctx.beginPath();points.forEach((pt,i)=>i?ctx.lineTo(x(pt.m),y(pt.balance)):ctx.moveTo(x(pt.m),y(pt.balance)));ctx.strokeStyle='#238b83';ctx.lineWidth=2.5;ctx.stroke();
      ctx.textAlign='center';ctx.textBaseline='top';ctx.fillStyle='#5d7080';
      const ticks=Math.min(w<500?3:6,n);
      for(let j=0;j<=ticks;j++){const m=Math.round(n*j/ticks);ctx.fillText(m===0?'Start':m%12===0?(m/12)+'y':m+'m',x(m),h-bottom+10);}
    }
  }
  function sync(k){
    const v=k==='tenure'?parseMonths():number(k);
    if(Number.isFinite(v)) range(k).value=String(v);
  }
  function update(){
    const validated=validation();
    if(!validated){
      $('export-button').disabled=true;
      $('emi-result').textContent='—';
      for(const id of ['duration-result','principal-result','interest-result','total-result','chart-total','legend-principal','legend-interest','interest-share'])setText(id,'—');
      $('schedule-body').replaceChildren();setText('schedule-count','Enter valid loan details to calculate.');
      last=null;schedule=[];
      for(const id of ['breakdown-chart','balance-chart']){const c=$(id);c.getContext('2d').clearRect(0,0,c.width,c.height);}
      return;
    }
    const {p,rate,n}=validated;
    const result=calculate(p,rate,n);
    schedule=result.rows;last={p,rate,n,...result};
    setText('emi-result',fmt(result.emi));
    setText('duration-result',n+' month'+(n===1?'':'s'));
    setText('principal-result',fmt(p));setText('interest-result',fmt(result.interestTotal));setText('total-result',fmt(result.total));
    setText('chart-total',short(result.total));setText('legend-principal',fmt(p));setText('legend-interest',fmt(result.interestTotal));
    setText('interest-share',Math.round(result.interestTotal/result.total*100)+'%');
    const fragment=document.createDocumentFragment();
    for(const row of schedule){
      const tr=document.createElement('tr');
      [row.m,fmt(row.payment),fmt(row.principal),fmt(row.interest),fmt(row.balance)].forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.append(td);});
      fragment.append(tr);
    }
    $('schedule-body').replaceChildren(fragment);
    setText('schedule-count','Showing '+n+' monthly instalment'+(n===1?'':'s'));
    $('export-button').disabled=false;
    charts();
  }
  function showMonths(m) {return unit==='years'?String(Number((m/12).toFixed(6))):String(m);}
  for(const k of fields){
    input(k).addEventListener('input',()=>{sync(k);update();});
    range(k).addEventListener('input',()=>{input(k).value=k==='tenure'?showMonths(Number(range(k).value)):range(k).value;update();});
  }
  document.querySelectorAll('.unit-button').forEach(b=>b.addEventListener('click',()=>{
    if(unit===b.dataset.unit)return;
    const months=parseMonths();unit=b.dataset.unit;configTenure();
    input('tenure').value=Number.isFinite(months)?showMonths(months):'';
    sync('tenure');update();
  }));
  $('loan-form').addEventListener('submit',e=>{e.preventDefault();update();});
  $('reset-button').addEventListener('click',()=>{unit='years';configTenure();input('amount').value='2500000';input('rate').value='8.5';input('tenure').value='20';fields.forEach(sync);update();});
  $('export-button').addEventListener('click',()=>{
    if(!schedule.length)return;
    const csv=['Month,EMI (INR),Principal (INR),Interest (INR),Outstanding balance (INR)',...schedule.map(r=>[r.m,...[r.payment,r.principal,r.interest,r.balance].map(v=>v.toFixed(2))].join(','))].join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    const link=document.createElement('a');link.href=url;link.download='emi-amortisation-schedule.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  configTenure();fields.forEach(sync);update();
  let frame=0;window.addEventListener('resize',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(charts);});
})();
