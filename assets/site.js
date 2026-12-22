// Shared by index.html and walk.html: language, contact links, booking form, floor plan.
(() => {
  const C = window.SITE;
  const T = {
    ar: {
      villa: 'فيلا 898', facts: window.SITE.demo ? 'نموذج تصميم الصالة والطعام' : '103.8 م²، غرفتا نوم، مفروشة بالكامل', mode360: 'جولة 360°', modeWalk: 'مشي حر', langBtn: 'EN',
      rotate: 'دوران تلقائي', plan: 'المخطط', book: 'احجز معاينة', whatsapp: 'واتساب', call: 'اتصل بنا', close: 'إغلاق',
      bookTitle: 'احجز معاينة', bookText: 'اترك بياناتك ويتواصل معك فريق ساكن لتحديد الموعد.', name: 'الاسم', phone: 'رقم الجوال',
      errName: 'اكتب اسمك.', errPhone: 'اكتب رقم جوال صحيح، مثل 0512345678.', send: 'إرسال الطلب', sending: 'جارٍ الإرسال',
      sent: 'وصلنا طلبك، وسنتواصل معك لتحديد الموعد.', failed: 'لم يُرسل الطلب. حاول مرة أخرى أو اتصل بنا على',
      viaWa: 'فتحنا لك واتساب برسالة جاهزة. اضغط إرسال ليصلنا طلبك.', viaMail: 'فتحنا لك البريد برسالة جاهزة. اضغط إرسال ليصلنا طلبك. إن لم يفتح، اتصل بنا على',
      loading: 'جارٍ تجهيز الجولة', loadErr: 'تعذّر تحميل الجولة. تحقق من الاتصال وحاول مرة أخرى.', retry: 'إعادة المحاولة',
      waHello: 'مرحباً، أود حجز معاينة لفيلا 898.', mailSubject: 'طلب معاينة فيلا 898',
      hintKeys: 'W A S D أو الأسهم للحركة، اسحب للالتفات، انقر على الأرض للمشي', hintTouch: 'اسحب للالتفات، والمس الأرض للمشي',
      fwd: 'للأمام', back: 'للخلف', left: 'يسار', right: 'يمين', motion: 'حرّك بالجوال',
      motionWalk: 'لفّ بالجوال لتنظر حولك، وامشِ لتتقدم. انتبه لما أمامك.', motionLook: 'لفّ بالجوال أو ارفعه لتنظر حولك. للمشي بخطواتك افتح المشي الحر.',
      motionDenied: 'لم يُسمح باستخدام حساسات الحركة. أغلق الصفحة وافتحها، ثم اختر السماح.', motionNone: 'حساسات الحركة غير متاحة في هذا المتصفح. افتح الرابط في Safari أو Chrome.'
    },
    en: {
      villa: 'Villa 898', facts: window.SITE.demo ? 'Living and dining design sample' : '103.8 m², 2 bedrooms, fully furnished', mode360: '360° tour', modeWalk: 'Free walk', langBtn: 'عربي',
      rotate: 'Auto-rotate', plan: 'Floor plan', book: 'Book a viewing', whatsapp: 'WhatsApp', call: 'Call us', close: 'Close',
      bookTitle: 'Book a viewing', bookText: 'Leave your details and the Saken team will contact you to set a time.', name: 'Name', phone: 'Mobile number',
      errName: 'Enter your name.', errPhone: 'Enter a valid mobile number, such as 0512345678.', send: 'Send request', sending: 'Sending',
      sent: 'We have your request and will contact you to set a time.', failed: 'Your request was not sent. Try again, or call us on',
      viaWa: 'WhatsApp is open with your message ready. Press send so we receive it.', viaMail: 'Your email app is open with the message ready. Press send so we receive it. If it did not open, call us on',
      loading: 'Preparing the tour', loadErr: 'The tour could not load. Check your connection and try again.', retry: 'Try again',
      waHello: 'Hello, I would like to book a viewing for Villa 898.', mailSubject: 'Viewing request: Villa 898',
      hintKeys: 'W A S D or arrows to move, drag to look, click the floor to walk', hintTouch: 'Drag to look, tap the floor to walk',
      fwd: 'Forward', back: 'Back', left: 'Left', right: 'Right', motion: 'Phone motion',
      motionWalk: 'Turn your phone to look around, and walk to move forward. Watch where you step.', motionLook: 'Turn or tilt your phone to look around. To move with your own steps, open Free walk.',
      motionDenied: 'Motion sensors were not allowed. Close the page, open it again and choose Allow.', motionNone: 'Motion sensors are not available in this browser. Open the link in Safari or Chrome.'
    }
  };
  const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
  const store = { get: () => { try { return localStorage.getItem('lang'); } catch { return null; } }, set: v => { try { localStorage.setItem('lang', v); } catch {} } };
  const asked = new URLSearchParams(location.search).get('lang') || store.get();
  const listeners = [];
  const App = window.App = {
    lang: asked === 'en' ? 'en' : 'ar',
    t: k => T[App.lang][k],
    onLang: fn => { listeners.push(fn); fn(App.lang); },
    // Blender metres on the unit -> % on floorplan_unit.jpg (orthographic camera: x -0.346..9.346, y -0.3..12.3)
    // demo plan: x -0.097..5.997, y -0.1..7.7
    planPos: (x, y) => C.demo ? { left: `${(x + 0.097) / 6.094 * 100}%`, top: `${(7.7 - y) / 7.8 * 100}%` } : { left: `${(x + 0.346) / 9.6923 * 100}%`, top: `${(12.3 - y) / 12.6 * 100}%` },
    rooms: all => C.demo ? all.filter(r => C.demo.includes(r.id)) : all,
    buildRooms(rooms, current, go) {
      const list = $('#rooms'), plan = $('#plan-body');
      list.replaceChildren(); plan.querySelectorAll('.pin').forEach(e => e.remove());
      rooms.forEach(r => {
        const b = document.createElement('button'), p = document.createElement('button');
        b.textContent = r[App.lang]; p.className = 'pin'; p.title = r[App.lang]; p.setAttribute('aria-label', r[App.lang]);
        Object.assign(p.style, App.planPos(r.x, r.y));
        [b, p].forEach(e => { e.dataset.room = r.id; e.onclick = () => go(r); });
        list.append(b); plan.append(p);
      });
      App.setRoom(current);
    },
    setRoom(id) {
      $$('[data-room]').forEach(e => e.classList.toggle('active', e.dataset.room === id));
      const a = $('#rooms .active'), l = $('#rooms');
      if (a && l.scrollWidth > l.clientWidth) l.scrollBy({ left: a.getBoundingClientRect().left + a.offsetWidth / 2 - l.getBoundingClientRect().left - l.clientWidth / 2, behavior: 'smooth' });
    },
    setHere(x, y, deg) {
      const h = $('#here');
      Object.assign(h.style, App.planPos(x, y));
      h.firstElementChild.style.transform = `rotate(${deg}deg)`;
    },
    progress(f) { $('#intro .bar span').style.width = `${Math.round(f * 100)}%`; },
    ready() { App.progress(1); $('#intro').classList.add('done'); },
    fail() { const i = $('#intro'); i.classList.remove('done'); i.querySelector('.bar').hidden = true; i.querySelector('.msg').textContent = App.t('loadErr'); i.querySelector('.btn').hidden = false; App.failed = true; }
  };

  document.body.insertAdjacentHTML('beforeend', `
    <dialog id="booking" aria-labelledby="bk-title"><form novalidate>
      <h2 id="bk-title" data-t="bookTitle"></h2><p data-t="bookText"></p>
      <label><span data-t="name"></span><input name="name" autocomplete="name" maxlength="80"><span class="err" data-err="name" role="alert"></span></label>
      <label><span data-t="phone"></span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20"><span class="err" data-err="phone" role="alert"></span></label>
      <div class="row"><button class="btn solid" type="submit" data-t="send"></button><button class="btn" type="button" data-close data-t="close"></button></div>
      <p class="status" role="status"></p>
    </form></dialog>`);
  const dlg = $('#booking'), form = dlg.querySelector('form'), status = dlg.querySelector('.status'), submit = form.querySelector('[type=submit]');
  const waLink = text => `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(text)}`;
  const callText = () => `\u2066${C.phone}\u2069`;

  function apply() {
    const h = document.documentElement;
    h.lang = App.lang; h.dir = App.lang === 'ar' ? 'rtl' : 'ltr';
    $$('[data-t]').forEach(e => { e.textContent = App.t(e.dataset.t); });
    $$('[data-label]').forEach(e => { e.title = App.t(e.dataset.label); e.setAttribute('aria-label', App.t(e.dataset.label)); });
    $$('[data-mode]').forEach(a => { a.href = `${a.dataset.mode}?lang=${App.lang}`; });
    const c = $('#contact');
    c.textContent = App.t(C.whatsapp ? 'whatsapp' : 'call');
    c.href = C.whatsapp ? waLink(App.t('waHello')) : `tel:${C.phone}`;
    if (C.whatsapp) { c.target = '_blank'; c.rel = 'noopener'; }
    if (App.failed) $('#intro .msg').textContent = App.t('loadErr');
    listeners.forEach(fn => fn(App.lang));
  }
  $('#lang').onclick = () => { App.lang = App.lang === 'ar' ? 'en' : 'ar'; store.set(App.lang); status.textContent = ''; form.querySelectorAll('.err').forEach(e => { e.textContent = ''; }); apply(); };
  $('#intro .btn').onclick = () => location.reload();
  $('#plan-toggle').onclick = e => e.currentTarget.setAttribute('aria-expanded', !$('#plan').classList.toggle('closed'));
  if (matchMedia('(max-width: 640px)').matches) $('#plan-toggle').click();

  $('#book').onclick = () => { status.textContent = ''; dlg.showModal(); };
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

  const digits = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[\s()-]/g, '');
  function normalPhone(raw) {
    const p = digits(raw), sa = p.match(/^(?:\+966|00966|966|0)?(5\d{8})$/);
    if (sa) return `+966${sa[1]}`;
    const intl = p.match(/^(?:\+|00)([1-9]\d{7,14})$/);
    return intl && !intl[1].startsWith('966') ? `+${intl[1]}` : null;
  }
  form.onsubmit = async e => {
    e.preventDefault();
    const name = form.elements.name.value.trim(), phone = normalPhone(form.elements.phone.value);
    form.querySelector('[data-err=name]').textContent = name ? '' : App.t('errName');
    form.querySelector('[data-err=phone]').textContent = phone ? '' : App.t('errPhone');
    status.textContent = '';
    if (!name || !phone) return (name ? form.elements.phone : form.elements.name).focus();
    const text = `${App.t('waHello')}\n${App.t('name')}: ${name}\n${App.t('phone')}: ${phone}`;
    if (C.bookingEndpoint) {
      submit.disabled = true; submit.textContent = App.t('sending');
      try {
        const r = await fetch(C.bookingEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ unit: 'Villa 898', name, phone, lang: App.lang, page: location.pathname }), signal: AbortSignal.timeout(15000) });
        if (!r.ok) throw new Error(r.status);
        form.reset(); status.textContent = App.t('sent');
      } catch { status.textContent = `${App.t('failed')} ${callText()}`; }
      submit.disabled = false; submit.textContent = App.t('send');
    } else if (C.whatsapp) {
      window.open(waLink(text), '_blank', 'noopener'); status.textContent = App.t('viaWa');
    } else {
      location.href = `mailto:${C.email}?subject=${encodeURIComponent(App.t('mailSubject'))}&body=${encodeURIComponent(text)}`;
      status.textContent = `${App.t('viaMail')} ${callText()}`;
    }
  };
  apply();
})();
