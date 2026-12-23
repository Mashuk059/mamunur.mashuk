(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const all = s => [...document.querySelectorAll(s)];
  const put = (id, value) => { document.getElementById(id).textContent = value; };
  const num = n => n.toLocaleString('en-CA', { maximumFractionDigits: 2 });
  const current = (el, active) => active ? el.setAttribute('aria-current', 'true') : el.removeAttribute('aria-current');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  put('year', Math.max(2026, new Date().getFullYear()));
  function menu(open) {
    $('#toggle').setAttribute('aria-expanded', String(open));
    $('#menu').classList.toggle('open', open);
  }
  $('#toggle').onclick = () => menu(!$('#menu').classList.contains('open'));
  document.addEventListener('click', e => { if (!e.target.closest('#toggle')) menu(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#menu').classList.contains('open')) {
      menu(false);
      $('#toggle').focus();
    }
  });
  document.addEventListener('focusin', e => { if (!e.target.closest('header')) menu(false); });
  const nav = all('#menu a');
  const home = !!$('#home');
  function spy() {
    let active = '#projects';
    if (home) {
      active = '#home';
      for (const a of nav) if ($(a.hash).getBoundingClientRect().top <= 145) active = a.hash;
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 3) active = '#contact';
    }
    nav.forEach(a => current(a, a.hash === active));
  }
  window.addEventListener('scroll', spy, { passive: true });
  window.addEventListener('resize', spy);
  spy();

  // The same model powers the home page and the individual project pages.
  function listen(form, fn) {
    form.onsubmit = e => e.preventDefault();
    form.addEventListener('input', fn);
    form.addEventListener('change', fn);
    form.addEventListener('reset', () => requestAnimationFrame(fn));
    fn();
  }
  if ($('#plan')) {
    const plan = $('#plan');
    function calculate() {
      const bad = plan.querySelector('input:invalid');
      $('#summary').hidden = !!bad;
      put('err', bad ? bad.labels[0].textContent + ' — ' + bad.validationMessage : '');
      if (bad) return;
      const [packs,hours,per,size,stock,trip] = ['packs','hours','per','size','stock','trip'].map(key => plan.elements[key].valueAsNumber);
      const need = packs * per, pallets = Math.ceil(need / size), missing = need - stock;
      const minutes = 60 * hours * size / need, diff = minutes - trip;
      put('needed', num(need));
      put('pallets', num(pallets));
      put('minutes', minutes < .01 ? '<0.01' : num(minutes));
      put('pct', num(100 * stock / need) + '%');
      $('#fill').style.width = Math.min(100, 100 * stock / need) + '%';
      const count = Math.ceil(missing / size);
      put('gap', missing > 0 ? 'Short by ' + num(missing) + ' unit' + (missing === 1 ? '' : 's') + '. Bring in ' + num(count) + ' more pallet' + (count === 1 ? '.' : 's.') :
        missing === 0 ? 'Stock exactly covers the shift.' : num(-missing) + ' extra unit' + (missing === -1 ? '' : 's') + ' after the shift.');
      const delay = Math.abs(diff) < .01 ? 'less than 0.01' : num(Math.abs(diff));
      put('timing', pallets === 1 ? 'One pallet covers the shift. No mid-shift trip is needed.' :
        diff === 0 ? 'Each trip arrives just as a pallet runs out. There is no buffer.' :
        diff < 0 ? 'The next pallet arrives ' + delay + ' min late. Shorten the trip interval or stage a buffer.' :
        'The next pallet arrives ' + delay + ' min before the first runs out.');
    }
    all('[data-qty]').forEach(b => b.onclick = () => { plan.elements.packs.value = b.dataset.qty; calculate(); });
    listen(plan, calculate);
  }

  let chart;
  if ($('#dash')) {
    const data = [];
    for (let day=1; day<=31; day++) ['A','B','C'].forEach((supplier,i) => {
      const planned=4+((day*7+i*11+day*day)%6);
      const received=planned-Number((day+3*i)%(6-i)===0);
      const onTime=received-Number((day*2+i+1)%(7-i)<i+1);
      const usage=78+((day*3+i*13)%56);
      data.push({day,supplier,planned,received,onTime,usage,stock:Math.round(usage*(1.35+((day*9+i*5)%16)/10)),
        pallets:received*(8+(day*3+i*5)%6),hours:8+((day+i)%5),dock:received*(24+((day*13+i*9)%35)),gaps:Number((day+4*i)%(11-i*2)===0)});
    });
    const sum = (items, key) => items.reduce((s,r) => s + r[key], 0);
    const date = d => '2026-10-' + String(d).padStart(2,'0');
    let csv = '';
    function update() {
      const from = $('#from').value, to = $('#to').value, supplier = $('#supplier').value;
      const error = $('#dash').querySelector(':invalid') ? 'Choose dates within October 2026.' :
        from > to ? 'The end date must be on or after the start date.' : '';
      put('date-err', error);
      $('#report').hidden = !!error;
      if (error) return;
      const rows = data.filter(r => date(r.day) >= from && date(r.day) <= to && (supplier === 'all' || supplier === r.supplier));
      const closing = rows.filter(r => date(r.day) === to);
      const planned = sum(rows,'planned'), received = sum(rows,'received');
      const metrics = [
        ['On-time delivery',(100*sum(rows,'onTime')/planned).toFixed(1)+'%'],
        ['Days of supply',(sum(closing,'stock')/sum(closing,'usage')).toFixed(2)],
        ['Pallets per labour hour',(sum(rows,'pallets')/sum(rows,'hours')).toFixed(1)],
        ['Avg. dock time',(sum(rows,'dock')/received).toFixed(1)+' min'],
        ['Shortage events',sum(rows,'gaps')], ['Received / planned',received+' / '+planned]
      ];
      $('#indicators').innerHTML = metrics.map(([label,v]) => '<span>'+label+'<b>'+v+'</b></span>').join('');
      const days = [...new Set(rows.map(r => r.day))].map(day => {
        const group = rows.filter(r => r.day === day);
        return [day,...['planned','received','onTime','gaps'].map(key => sum(group,key))];
      });
      $('#rows').innerHTML = days.map(d => '<tr><td>'+d.join('</td><td>')+'</td></tr>').join('');
      csv = ['Date,Supplier,Planned loads,Received loads,On time,Usage units,Closing units,Pallets,Labour hours,Dock minutes,Shortages',
        ...rows.map(r => [date(r.day),r.supplier,r.planned,r.received,r.onTime,r.usage,r.stock,r.pallets,r.hours,r.dock,r.gaps].join(','))].join('\r\n');
      if (!window.Chart) { $('.chart').hidden = true; return; }
      const plot = {labels:days.map(d => 'Oct '+d[0]), datasets:[
        {label:'Planned',data:days.map(d => d[1]),backgroundColor:'#1e5b7e',borderRadius:3},
        {label:'Received',data:days.map(d => d[2]),backgroundColor:'#ecac37',borderRadius:3}
      ]};
      if (chart) { chart.data = plot; chart.update('none'); }
      else chart = new Chart($('#graph'), {type:'bar',data:plot,options:{responsive:true, maintainAspectRatio:false,animation:false,
        scales:{y:{beginAtZero:true,ticks:{precision:0}},x:{grid:{display:false},ticks:{maxRotation:0}}},plugins:{legend:{position:'bottom'}}}});
    }
    $('#export').onclick = () => {
      const a = document.createElement('a');
      a.download='sample-deliveries-'+$('#supplier').value+'-'+$('#from').value+'-to-'+$('#to').value+'.csv';
      a.href=URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8;'}));
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    };
    listen($('#dash'), update);
  }

  function showStage(id) {
    all('[data-stage]').forEach(a => current(a, a.hash === '#'+id));
    all('.stage').forEach(item => item.hidden = item.id !== id);
  }
  function showTool(id) {
    all('[data-tab]').forEach(a => current(a, a.dataset.tab === id));
    all('.tool').forEach(t => t.hidden = t.id !== id);
    if (chart && id === 'dashboard') requestAnimationFrame(() => chart.resize());
    if (window.ScrollTrigger && !reduce) ScrollTrigger.refresh();
  }
  function remember(hash) {
    try { history.replaceState(null,'',hash); } catch (_) { /* Local preview may restrict history. */ }
  }
  function route() {
    if (!home) return;
    const hash = location.hash.slice(1);
    if (/^stage[0-7]$/.test(hash) || all('[data-tab]').some(a => a.dataset.tab === hash)) {
      if (hash.startsWith('stage')) { showStage(hash); showTool('flow'); }
      else showTool(hash);
      requestAnimationFrame(() => $('#tools').scrollIntoView());
    } else {
      const dest = {about:'experience',resume:'experience',portfolio:'projects',blog:'projects',services:'expertise'}[hash];
      if (typeof dest === 'string') document.getElementById(dest).scrollIntoView();
    }
  }
  if (home) {
    showStage('stage0'); showTool('planner');
    all('[data-tab],[data-stage],.pin').forEach(a => a.onclick = e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (a.classList.contains('pin')) {
        if (a.hash === location.hash) route();
        else location.hash = a.hash;
        return;
      }
      remember(a.hash);
      if (a.hasAttribute('data-tab')) showTool(a.dataset.tab);
      else showStage(a.hash.slice(1));
    });
    window.addEventListener('hashchange', route);
    window.addEventListener('load', route, {once:true});
    all('[data-filter]').forEach(b => b.onclick = () => {
      all('[data-filter]').forEach(f => f.setAttribute('aria-pressed', String(b===f)));
      all('[data-cat]').forEach(card => card.hidden = b.dataset.filter !== 'All' && card.dataset.cat !== b.dataset.filter);
      if (window.ScrollTrigger && !reduce) ScrollTrigger.refresh();
    });
  }
  all('[data-version]').forEach(b => b.onclick = () => {
    all('[data-version]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn===b));
      document.getElementById(btn.dataset.version).hidden = btn!==b;
    });
  });

  const photos = all('.photo'), viewer = $('dialog');
  let index = 0;
  function display(i) {
    index = (i+photos.length)%photos.length;
    const a = photos[index];
    $('#full').src = a.href;
    $('#full').alt = a.dataset.label;
    put('caption', a.dataset.label);
    put('counter', (index+1)+' / '+photos.length);
  }
  if ($('#more')) {
    const expand = open => {
      photos.forEach((a,i) => a.hidden = !open && i >= 4);
      $('#more').setAttribute('aria-expanded', String(open));
      put('more', open ? 'Show fewer' : 'All 8 photos');
    };
    expand(false);
    $('#more').onclick = () => expand($('#more').getAttribute('aria-expanded')!=='true');
  }
  if (viewer.showModal && photos.length) {
    photos.forEach((a,i) => a.onclick = e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); display(i); viewer.showModal();
    });
    $('#prev').onclick = () => display(index-1);
    $('#next').onclick = () => display(index+1);
    $('#close').onclick = () => viewer.close();
    viewer.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') display(index+1);
      if (e.key === 'ArrowLeft') display(index-1);
    });
  }
  if ($('#contact-form')) {
    const address = $('.email a').textContent.trim();
    $('#copy').onclick = async () => {
      try { await navigator.clipboard.writeText(address); put('status','Email address copied.'); }
      catch (_) {
        const range = document.createRange(), sel = getSelection();
        range.selectNodeContents($('.email a')); sel.removeAllRanges(); sel.addRange(range);
        put('status','Email selected. Use your device’s copy command.');
      }
    };
    if (location.protocol==='file:' || ['localhost','127.0.0.1','[::1]'].includes(location.hostname)) {
      put('service','Local preview opens a draft in your email app.');
      $('#contact-form button span').textContent = 'Open email app';
      $('#contact-form').onsubmit = e => {
        e.preventDefault();
        const f = new FormData(e.target);
        location.href = 'mailto:'+address+'?subject='+encodeURIComponent(f.get('subject'))+'&body='+
          encodeURIComponent(f.get('message')+'\n\n'+f.get('name')+'\n'+f.get('email'));
      };
    }
  }
  if (!reduce && window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    all('[data-value]').forEach(b => {
      const counter={val:0};
      gsap.to(counter, {val:Number(b.dataset.value),duration:.8,ease:'power2.out',
        onUpdate:() => b.textContent=Math.round(counter.val),scrollTrigger:{trigger:'.stats',start:'top 99%',once:true}});
    });
    all('section.section > .wrap').forEach(el => {
      gsap.from(el, {y:14,duration:.48,ease:'power2.out',scrollTrigger:{trigger:el,start:'top 96%',once:true}});
    });
  }
})();
