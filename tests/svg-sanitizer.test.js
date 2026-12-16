import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeSvg } from '../src/core/sanitize-svg.ts';

const bytes=value=>new TextEncoder().encode(value);
const clean='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><title>Nyíl &amp; fény</title><path fill="#2563eb" d="M2 12 L22 12 M16 6 L22 12 L16 18"/></svg>';

test('SVG sanitizer canonicalizes a restricted static image and safely escapes metadata text',()=>{
 const result=sanitizeSvg(bytes(clean));assert.ok(result);
 assert.equal(new TextDecoder().decode(result),'<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>Nyíl &amp; fény</title><path d="M2 12 L22 12 M16 6 L22 12 L16 18" fill="#2563eb"/></svg>');
});

test('SVG sanitizer rejects active content, external references, CSS and XML entity declarations',()=>{
 const attacks=[
  '<!DOCTYPE svg [<!ENTITY x SYSTEM "https://attacker.invalid/x">]><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><script>alert(1)</script></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" onload="alert(1)"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><image href="https://attacker.invalid/a"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path fill="url(https://attacker.invalid/a)" d="M0 0"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" style="background:url(https://attacker.invalid/a)"/>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><title><g/></title></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0"/><g></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100000 1"/>',
  '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>'
 ];
 for(const attack of attacks)assert.equal(sanitizeSvg(bytes(attack)),null,attack);
});

test('SVG sanitizer rejects malformed UTF-8, oversized files and excessive nesting',()=>{
 assert.equal(sanitizeSvg(new Uint8Array([0xc3,0x28])),null);
 assert.equal(sanitizeSvg(new Uint8Array(512*1024+1)),null);
 const deep='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">'+'<g>'.repeat(33)+'<path d="M0 0"/>'+'</g>'.repeat(33)+'</svg>';
 assert.equal(sanitizeSvg(bytes(deep)),null);
});
