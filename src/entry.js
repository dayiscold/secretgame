// Only one episode owns the canvas, the audio context and the input listeners.
if (new URLSearchParams(location.search).get('episode') === 'window') {
  document.body.classList.add('winter');
  document.title = 'Сосед с четвёртого · После смены';
  document.getElementById('menu').innerHTML = '<p>Загружаю эпизод «Сосед с четвёртого»…</p>';
  try {
    await import('./house-main.js');
  } catch (error) {
    console.error('Сосед с четвёртого',error);
    const menu=document.getElementById('menu');
    menu.innerHTML='<section class="titleblock"><h2>Сосед с четвёртого</h2><p></p><div class="actions"><button class="primary">Повторить</button><a href="./">К выбору истории</a></div></section>';
    menu.querySelector('p').textContent=error.code==='NO_WEBGL2'
      ? 'Браузер не смог запустить WebGL 2. Проверьте аппаратное ускорение или откройте игру в другом браузере.'
      : 'Не удалось загрузить эпизод. Проверьте подключение к серверу игры и повторите попытку.';
    menu.querySelector('button').onclick=()=>location.reload();
  }
} else {
  await import('./main.js');
}
