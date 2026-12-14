/* Progressive enhancement only. Native links, reading and details work without JS. */
(() => {
  const root=document.documentElement;
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  const button=document.querySelector('.motion-choice');
  let chosenOff=false;
  const preference=()=>{
    const off=chosenOff||media.matches;
    root.dataset.motion=off?'off':'on';
    button.setAttribute('aria-pressed',String(off));
    button.disabled=media.matches;
    button.title=media.matches?'Reduced motion follows your system preference':'Reduce decorative entrance motion';
  };
  button.hidden=false;
  button.addEventListener('click',()=>{chosenOff=!chosenOff;preference();});
  media.addEventListener('change',preference);
  preference();
  if(typeof IntersectionObserver==='undefined')return;
  const observer=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(!entry.isIntersecting)return;
      entry.target.dataset.arrived='true';
      observer.unobserve(entry.target);
    });
  },{threshold:.08});
  document.querySelectorAll('[data-reveal]').forEach(node=>observer.observe(node));
})();
