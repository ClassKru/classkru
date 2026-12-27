const $ = (selector,scope=document)=>scope.querySelector(selector);
const $$ = (selector,scope=document)=>Array.from(scope.querySelectorAll(selector));
const reduceMedia=matchMedia('(prefers-reduced-motion: reduce)');
let motions=[];
function stopMotion(){motions.forEach(a=>a.cancel());motions=[]}
function intro(){
  stopMotion();
  const hero=$('.hero');
  if(!hero||reduceMedia.matches||!hero.animate)return;
  const w=hero.clientWidth,h=hero.clientHeight,small=w<=700;
  const cards=$$('.float').filter(el=>el.offsetWidth);
  const radius=small?Math.min(.285*w,142):Math.min(w*.191,h*.292);
  function play(el,frames,duration,delay,easing='cubic-bezier(.2,.82,.25,1)'){
    motions.push(el.animate(frames,{duration,delay,easing,fill:'backwards'}));
  }
  cards.forEach((el,i)=>{
    const x=w/2-el.offsetLeft-el.offsetWidth/2,y=h*(small?.427:.46)-el.offsetTop-el.offsetHeight/2;
    const arc={7:1.96,2:-.76,1:.28,8:1.13,6:2.85,0:-1.57,3:-2.5};
    const a=small?arc[el.dataset.work]:i*2*Math.PI/cards.length-2.16;
    const angle=parseFloat(getComputedStyle(el).getPropertyValue('--a'));
    const tr=(theta,r,s,deg)=>`translate(${x+Math.cos(theta)*r}px,${y+Math.sin(theta)*r}px) rotate(${deg}deg) scale(${s})`;
    const size=small?.46:.40,tilt=Math.cos(a)*39;
    play(el,[
      {opacity:0,transform:tr(a-.38,radius*.67,size*.7,tilt-34),offset:0,easing:'ease-out'},
      {opacity:1,transform:tr(a-.12,radius,size,tilt-8),offset:.22,easing:'ease-in-out'},
      {opacity:1,transform:tr(a,radius*1.04,size,tilt),offset:.33,easing:'cubic-bezier(.58,.04,.15,1)'},
      {opacity:1,transform:`translate(${-x*.013}px,${-y*.013}px) rotate(${angle*1.14}deg) scale(1.012)`,offset:.84,easing:'ease-out'},
      {opacity:1,transform:`translate(0px,0px) rotate(${angle}deg) scale(1)`,offset:1}
    ],1160,(i%5)*21,'linear');
  });
  $$('.copy h1>span,.copy p').forEach((el,i)=>play(el,[{opacity:0,transform:'translateY(16px) scale(.97)'},{opacity:1,transform:'none'}],450,520+i*64));
  play($('.copy em b'),[{transform:'rotate(-2deg) scaleX(0)'},{transform:'rotate(-2deg) scaleX(1)'}],270,910);
  play($('.actions'),[{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],290,675);
  play($('.discover'),[{opacity:0},{opacity:1}],340,770);
}
reduceMedia.addEventListener('change',stopMotion);
window.addEventListener('resize',()=>{if(motions.length)stopMotion()});

if(!location.hash) intro();
