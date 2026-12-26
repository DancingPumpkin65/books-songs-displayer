const background = document.querySelector('#background')

background.addEventListener('click', () => {
  const active = background.getAttribute('aria-pressed') === 'true'
  background.setAttribute('aria-pressed', String(!active))
})
