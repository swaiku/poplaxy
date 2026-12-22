import { getNextFocus } from '@bbc/tv-lrud-spatial'
import { back } from './store.svelte.js'

const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
const scope = () => document.querySelector('#app > main:not([inert]) [data-modal]:not([inert])') ?? document.querySelector('#app > main:not([inert])')

export function focus(el, instant) {
  if (!el) return
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: 'center', inline: 'center', behavior: instant ? 'instant' : 'smooth' })
}

// Premier focus d'une page : l'élément marqué data-first, sinon le premier disponible.
export const focusFirst = (root = scope()) => focus(root?.querySelector('[data-first]') ?? root?.querySelector('button, input'), true)

// Page ouverte avant l'arrivée de son contenu : le focus la rejoint au chargement.
export const focusIfLost = () => scope()?.contains(document.activeElement) || focusFirst()

// Vrai mouvement de souris, et non un défilement de la page sous un pointeur immobile.
// movementX ne suffit pas : WebKitGTK le laisse à 0.
export function mouseTracker() {
  let x, y
  return (e) => {
    const moved = x !== undefined && (x !== e.screenX || y !== e.screenY)
    x = e.screenX
    y = e.screenY
    return moved && e.pointerType === 'mouse'
  }
}

export function startRemote() {
  const moved = mouseTracker()
  const using = (mouse) => document.documentElement.classList.toggle('mouse', mouse) // le focus est plus discret à la souris
  addEventListener('keydown', (e) => {
    using(false)
    const input = e.target.tagName === 'INPUT' ? e.target : null
    if (e.key === 'Escape' || (e.key === 'Backspace' && !input)) {
      e.preventDefault()
      back()
      return
    }
    if (e.key === 'F11') return window.linux?.window('fullscreen')
    // OK maintenu : un seul clic, sinon la page suivante le reçoit aussi.
    if (e.key === 'Enter' && e.repeat) return e.preventDefault()
    if (!ARROWS.includes(e.key)) return
    if (input) {
      if (e.key === 'ArrowLeft' && input.selectionStart > 0) return
      if (e.key === 'ArrowRight' && input.selectionEnd < input.value.length) return
    }
    e.preventDefault()
    const root = scope()
    if (!root?.contains(document.activeElement)) return focusFirst(root)
    const next = getNextFocus(document.activeElement, e.key, root)
    if (next) return focus(next, e.repeat)
    // Bout de liste : petit rebond dans la direction demandée.
    const [x, y] = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key]
    if (!e.repeat) document.activeElement.animate({ translate: ['0 0', `${x}px ${y}px`, '0 0'] }, { duration: 220, easing: 'ease-out' })
  })
  // À la souris, survoler vaut sélectionner.
  addEventListener('pointermove', (e) => {
    if (!moved(e)) return
    using(true)
    const el = e.target.closest?.('button:not([tabindex="-1"])')
    if (el && el !== document.activeElement && document.activeElement?.tagName !== 'INPUT') el.focus({ preventScroll: true })
  })
  // Bouton « précédent » de la souris.
  addEventListener('mouseup', (e) => e.button === 3 && back())
  window.back = back // bouton Retour de la télécommande Android
}
