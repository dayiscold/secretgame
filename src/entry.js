// Only one episode owns the canvas, the audio context and the input listeners.
const episode=new URLSearchParams(location.search).get('episode');
if (episode==='window'||episode==='1998') {
  const archive=episode==='1998';
  const title=archive?'Окно напротив':'Сосед с четвёртого';
  document.body.classList.add('winter');
  document.title = title+' · После смены';
  document.getElementById('menu').textContent = 'Загружаю эпизод «'+title+'»…';
  try {
    if(archive)await import('./winter-main.js');
    else await import('./house-main.js');
  } catch (error) {
    console.error(title,error);
    const menu=document.getElementById('menu');
    menu.innerHTML='<section class="titleblock"><h2></h2><p></p><div class="actions"><button class="primary">Повторить</button><a href="./">К выбору истории</a></div></section>';
    menu.querySelector('h2').textContent=title;
    menu.querySelector('p').textContent=error.code==='NO_WEBGL2'
      ? 'Браузер не смог запустить WebGL 2. Проверьте аппаратное ускорение или откройте игру в другом браузере.'
      : 'Не удалось загрузить эпизод. Проверьте подключение к серверу игры и повторите попытку.';
    menu.querySelector('button').onclick=()=>location.reload();
  }
} else {
  await import('./main.js');
}
