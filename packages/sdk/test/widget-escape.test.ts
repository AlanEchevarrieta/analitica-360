import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { escaparHtmlWidget } from '../src/widget/index.js';

describe('escaparHtmlWidget', () => {
  it('neutraliza etiquetas HTML y atributos maliciosos para prevenir XSS', () => {
    const payload = '<img src=x onerror="alert(1)"> & \'test\'';
    assert.equal(
      escaparHtmlWidget(payload),
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;test&#39;',
    );
  });

  it('maneja null y undefined de forma segura', () => {
    assert.equal(escaparHtmlWidget(null), '');
    assert.equal(escaparHtmlWidget(undefined), '');
  });
});
