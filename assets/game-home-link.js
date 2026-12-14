(() => {
  const style = document.createElement('style');
  style.textContent = `
    .ssamnori-home-link {
      position: fixed; right: 16px; bottom: 16px; z-index: 9999;
      display: flex; align-items: center; justify-content: center;
      width: 56px; height: 56px; box-sizing: border-box;
      border: 1px solid #d8dee8; border-radius: 50%; background: #fff;
      box-shadow: 0 3px 14px rgba(0,0,0,.22);
    }
    .ssamnori-home-link:hover { background: #f0f8ff; }
    .ssamnori-home-link:focus-visible { outline: 3px solid #1677d2; outline-offset: 3px; }
    .ssamnori-home-link img { display: block; width: 46px; height: auto; }
    @media print { .ssamnori-home-link { display: none !important; } }
  `;
  document.head.append(style);
  const link = document.createElement('a');
  link.className = 'ssamnori-home-link';
  link.href = 'https://hanssam622.github.io/ssamnori/';
  link.title = '쌤노리 홈';
  link.setAttribute('aria-label', '쌤노리 홈으로 이동');
  const logo = document.createElement('img');
  logo.src = '../../assets/ssamnori-logo.png';
  logo.alt = '';
  link.append(logo);
  document.body.append(link);
})();
