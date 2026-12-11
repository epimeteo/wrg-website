// Site behavior: accessible menu panel + scroll engine (recovery line,
// parallax, secondary reveals, header tone). Content is fully usable without JS.

const root = document.querySelector<HTMLElement>('[data-wrg-header]');
const page = document.querySelector<HTMLElement>('.wrg-page');

/* ---------------------------------------------------------------- Menu */
if (root && page) {
  const menu = root.querySelector<HTMLElement>('[data-menu]')!;
  const panel = menu.querySelector<HTMLElement>('.menu-panel')!;
  const openBtn = root.querySelector<HTMLButtonElement>('[data-menu-open]')!;
  const closeBtn = menu.querySelector<HTMLButtonElement>('.menu-close')!;
  const bar = root.querySelector<HTMLElement>('.hdr-bar')!;
  const groups = Array.from(menu.querySelectorAll<HTMLButtonElement>('[data-group]'));

  const setInert = (on: boolean) => {
    const els = [...page.querySelectorAll<HTMLElement>('.wrg-main, .wrg-foot'), bar];
    els.forEach((el) => (on ? el.setAttribute('inert', '') : el.removeAttribute('inert')));
    document.documentElement.style.overflow = on ? 'hidden' : '';
    document.documentElement.toggleAttribute('data-menu-open', on);
  };

  const setGroup = (key: string | null) => {
    groups.forEach((g) => g.setAttribute('aria-expanded', String(g.dataset.group === key)));
  };

  const open = () => {
    const activeGroup = groups.find((g) => g.hasAttribute('data-active-group'));
    setGroup(activeGroup ? activeGroup.dataset.group! : null);
    menu.dataset.open = 'true';
    openBtn.setAttribute('aria-expanded', 'true');
    setInert(true);
    requestAnimationFrame(() => closeBtn.focus());
  };

  const close = () => {
    if (menu.dataset.open !== 'true') return;
    menu.dataset.open = 'false';
    openBtn.setAttribute('aria-expanded', 'false');
    setInert(false);
    openBtn.focus();
  };

  openBtn.addEventListener('click', open);
  menu.querySelectorAll('[data-menu-close]').forEach((b) => b.addEventListener('click', close));
  groups.forEach((g) =>
    g.addEventListener('click', () => setGroup(g.getAttribute('aria-expanded') === 'true' ? null : g.dataset.group!)),
  );

  menu.addEventListener('keydown', (e) => {
    if (menu.dataset.open !== 'true') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusable = Array.from(panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')).filter(
      (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden',
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
}

/* ------------------------------------------------------- Scroll engine */
if (root && page) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  page.setAttribute('data-rv', '');
  let state = { dark: false, top: true, compact: false };
  let raf = 0;

  const tick = () => {
    const vh = window.innerHeight;
    const canScroll = document.documentElement.scrollHeight > vh + 4;
    const still = reduce || !canScroll;
    const pr = page.getBoundingClientRect();
    const wide = pr.width >= 1024;

    page.querySelectorAll<HTMLElement>('[data-cur]').forEach((s) => {
      const r = s.getBoundingClientRect();
      const p = still ? 1 : Math.max(0, Math.min(1, (vh * 0.62 - r.top) / Math.max(1, r.height)));
      s.style.setProperty('--cur', p.toFixed(4));
      s.toggleAttribute('data-reached', still || p > 0.01);
      s.toggleAttribute('data-done', still || p > 0.97);
    });

    page.querySelectorAll<HTMLElement>('[data-depth]').forEach((el) => {
      if (still || !wide) {
        el.style.setProperty('--py', '0px');
        return;
      }
      const r = el.getBoundingClientRect();
      const d = parseFloat(el.dataset.depth || '0.08');
      const c = r.top + r.height / 2 - vh / 2;
      el.style.setProperty('--py', `${Math.max(-56, Math.min(56, -c * d)).toFixed(1)}px`);
    });

    page.querySelectorAll<HTMLElement>('.rv:not([data-in])').forEach((el) => {
      if (still || el.getBoundingClientRect().top < vh * 0.94) el.setAttribute('data-in', '');
    });

    const pg = still ? 0 : Math.max(0, Math.min(1, -pr.top / Math.max(1, pr.height - vh)));
    root.style.setProperty('--pg', pg.toFixed(4));

    let dark = false;
    page.querySelectorAll<HTMLElement>('[data-tone="dark"]').forEach((s) => {
      const r = s.getBoundingClientRect();
      if (r.top <= 38 && r.bottom > 38) dark = true;
    });
    const sy = window.scrollY;
    const next = { dark, top: still || sy < 24, compact: !still && sy > 64 };
    if (next.dark !== state.dark || next.top !== state.top || next.compact !== state.compact) {
      state = next;
      root.dataset.dark = String(next.dark);
      root.dataset.top = String(next.top);
      root.dataset.compact = String(next.compact);
    }
  };

  const onScroll = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      tick();
    });
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  tick();
  window.addEventListener('load', tick);
}

/* ------------------------------------------------- Shared micro-interactions
   Every behavior below is opt-in through a data attribute, so any page can use
   it. Without JS (or with reduced motion) the markup already shows the final
   state: full numbers, a filled progress line, a scrollable review list. */
if (page) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const throttle = (fn: () => void) => {
    let f = 0;
    return () => {
      if (f) return;
      f = requestAnimationFrame(() => {
        f = 0;
        fn();
      });
    };
  };

  /* "On this page" rail: the dot of the visible section grows and its label slides in. */
  page.querySelectorAll<HTMLElement>('[data-rail]').forEach((rail) => {
    const links = Array.from(rail.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'));
    const targets = links.map((a) => document.getElementById(a.hash.slice(1)));
    const update = () => {
      const line = window.innerHeight * 0.4;
      let idx = 0;
      targets.forEach((t, i) => {
        if (t && t.getBoundingClientRect().top <= line) idx = i;
      });
      links.forEach((a, i) => (i === idx ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    };
    const on = throttle(update);
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    update();
  });

  /* Count-up figures: they start one after another and all land together. */
  const groups = Array.from(page.querySelectorAll<HTMLElement>('[data-count-group]'));
  if (!reduce && groups.length) {
    const eases = [
      (t: number) => 1 - Math.pow(1 - t, 3),
      (t: number) => 1 - Math.pow(1 - t, 5),
      (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
      (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    ];
    const run = (g: HTMLElement) => {
      const items = Array.from(g.querySelectorAll<HTMLElement>('[data-count]'));
      const total = 1800;
      const t0 = performance.now();
      items.forEach((el, i) => {
        const to = parseFloat(el.dataset.count || '0');
        const start = i * 140;
        const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
        el.textContent = fmt(0);
        const ease = eases[i % eases.length];
        const step = (now: number) => {
          const t = Math.max(0, Math.min(1, (now - t0 - start) / (total - start)));
          el.textContent = fmt(to * ease(t));
          if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    };
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          io.unobserve(e.target);
          run(e.target as HTMLElement);
        }),
      { threshold: 0.4 },
    );
    groups.forEach((g) => io.observe(g));
  }

  /* Progress line: fills with scroll and lights each stage in order. */
  page.querySelectorAll<HTMLElement>('[data-progress]').forEach((el) => {
    const steps = Array.from(el.querySelectorAll<HTMLElement>('[data-step]'));
    const update = () => {
      const vh = window.innerHeight;
      const r = el.getBoundingClientRect();
      const p = reduce ? 1 : Math.max(0, Math.min(1, (vh * 0.85 - r.top) / Math.max(1, vh * 0.55)));
      el.style.setProperty('--p', p.toFixed(4));
      steps.forEach((s, i) => s.toggleAttribute('data-on', p >= (steps.length > 1 ? i / (steps.length - 1) : 0) - 0.001));
    };
    el.setAttribute('data-live', '');
    const on = throttle(update);
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    update();
  });

  /* Review carousel: drifts continuously; it stops while the pointer is over
     it or a card has keyboard focus, so a review can be read. */
  page.querySelectorAll<HTMLElement>('[data-marquee]').forEach((box) => {
    const track = box.querySelector<HTMLElement>('[data-marquee-track]');
    if (!track || reduce) return;
    const items = Array.from(track.children) as HTMLElement[];
    items.forEach((it) => {
      const c = it.cloneNode(true) as HTMLElement;
      c.setAttribute('aria-hidden', 'true');
      c.setAttribute('inert', '');
      c.classList.remove('rv');
      track.appendChild(c);
    });
    box.setAttribute('data-live', '');
    box.querySelector('[tabindex]')?.removeAttribute('tabindex');
    const SPEED = 42;
    let x = 0;
    let v = SPEED;
    let held = false;
    let last = performance.now();
    // The loop only runs while the carousel is on screen and the menu is closed.
    let visible = false;
    let running = false;
    let half = track.scrollWidth / 2;
    const loop = (now: number) => {
      if (!visible || document.documentElement.hasAttribute('data-menu-open')) {
        running = false;
        return;
      }
      const dt = Math.min(64, now - last) / 1000;
      last = now;
      v += ((held ? 0 : SPEED) - v) * Math.min(1, dt * 4);
      x = (x + v * dt) % half;
      track.style.transform = `translate3d(${-x}px,0,0)`;
      requestAnimationFrame(loop);
    };
    const start = () => {
      if (running || !visible) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(loop);
    };
    new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      start();
    }).observe(box);
    new MutationObserver(start).observe(document.documentElement, { attributes: true, attributeFilter: ['data-menu-open'] });
    window.addEventListener('resize', () => (half = track.scrollWidth / 2));
    box.addEventListener('pointerenter', () => (held = true));
    box.addEventListener('pointerleave', () => (held = false));
    box.addEventListener('focusin', () => (held = true));
    box.addEventListener('focusout', () => (held = false));
  });

  /* "Copy number": copies the phone number, draws a check and says "Copied" for 1.8 s. */
  page.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
    if (!navigator.clipboard) return;
    btn.hidden = false;
    const label = btn.querySelector<HTMLElement>('.copy-label')!;
    const status = btn.parentElement?.querySelector<HTMLElement>('[data-copy-status]');
    let timer = 0;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy || '');
      } catch {
        return;
      }
      btn.setAttribute('data-copied', '');
      label.textContent = 'Copied';
      if (status) status.textContent = 'Phone number copied';
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        btn.removeAttribute('data-copied');
        label.textContent = 'Copy number';
        if (status) status.textContent = '';
      }, 1800);
    });
  });
}
