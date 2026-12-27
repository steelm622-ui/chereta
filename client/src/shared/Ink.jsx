import { useLayoutEffect, useRef } from 'react';
// Marker that glides to the current menu item. Put it last inside the <nav>.
export default function Ink() {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current, nav = el.parentElement;
    const place = () => {
      const b = nav.querySelector('[aria-current=page]'); el.style.opacity = b && b.offsetWidth ? 1 : 0; if (!b) return;
      el.style.transform = `translate(${b.offsetLeft}px,${b.offsetTop}px)`; el.style.width = b.offsetWidth + 'px'; el.style.height = b.offsetHeight + 'px';
    };
    place(); if (!window.ResizeObserver) return undefined;
    const ro = new ResizeObserver(place); ro.observe(nav); return () => ro.disconnect();
  });
  return <i ref={ref} className="ink" aria-hidden="true" />;
}
