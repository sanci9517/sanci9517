'use strict';
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
 const entering = new IntersectionObserver(items => {
   for (const item of items) {
     if (!item.isIntersecting) continue;
     item.target.classList.add('entered');
     entering.unobserve(item.target);
   }
 }, {threshold:.16});
 document.querySelectorAll('[data-enter]').forEach(x=>entering.observe(x));
}
