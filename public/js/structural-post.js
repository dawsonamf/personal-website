(function () {
  'use strict';
  var content = document.getElementById('post-content');
  if (!content) return;

  content.addEventListener('click', function (event) {
    var button = event.target instanceof Element ? event.target.closest('.code-copy-btn') : null;
    if (!button || !content.contains(button)) return;
    var code = button.parentElement.querySelector('code');
    if (!code || !navigator.clipboard) return;
    navigator.clipboard.writeText(code.textContent || '').then(function () {
      button.classList.add('copied');
      setTimeout(function () { button.classList.remove('copied'); }, 1500);
    }).catch(function () {
      // Keep the code selectable when the browser denies clipboard permission.
      var selection = window.getSelection();
      var range = document.createRange();
      range.selectNodeContents(code);
      if (selection) { selection.removeAllRanges(); selection.addRange(range); }
    });
  });

  if (window.mermaid && content.querySelector('.mermaid')) {
    var css = getComputedStyle(document.documentElement);
    function color(name, fallback) { return css.getPropertyValue(name).trim() || fallback; }
    var bg = color('--bg', '#2c2c2c');
    var text = color('--text', '#e6f1ff');
    var line = color('--neutral-gray', text);
    window.mermaid.initialize({
      startOnLoad: false, theme: 'base',
      themeVariables: { background: bg, primaryColor: bg, primaryTextColor: text, primaryBorderColor: line, lineColor: line, nodeTextColor: text, mainBkg: bg, nodeBorder: line, edgeLabelBackground: bg },
      flowchart: { curve: 'basis', padding: 16 },
    });
    window.mermaid.run({ nodes: content.querySelectorAll('.mermaid') }).catch(function (error) {
      console.warn('Unable to render post diagrams', error);
    });
  }
})();
