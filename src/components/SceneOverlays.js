import { h } from 'vue'
import AdviceForm from './AdviceForm.vue'
import featherWhiteUrl from '../assets/Feather_White.png'
import boatWhiteUrl from '../assets/Boat_White.png'
import startLogoUrl from '../assets/Toss a bottle _logo.png'
import ketnetLogoUrl from '../assets/Ketnet_logo.png'
import paperUrl from '../assets/Paper.png'

function renderBranding() {
  return h('footer', { class: 'overlay-branding' }, [
    h('img', { src: ketnetLogoUrl, alt: 'Ketnet' }),
    h('p', 'Tyron Zinga | Inne De Baerdemaeker'),
  ])
}

export function renderSceneOverlays(state, actions) {
  const overlays = [
    h('label', { class: 'scene-volume-control' }, [
      h('span', 'Volume'),
      h('input', {
        type: 'range',
        min: 0,
        max: 1,
        step: 0.01,
        value: state.volume,
        'aria-label': 'Volume',
        onInput: (event) => actions.setVolume(Number(event.target.value)),
      }),
      h('output', { 'aria-live': 'off' }, `${Math.round(state.volume * 100)}%`),
    ]),
  ]

  if (state.introVisible) {
    overlays.push(h('div', {
      class: 'start-overlay',
      role: 'region',
      'aria-labelledby': 'start-title',
    }, [
      h('div', { class: 'start-card' }, [
        h('h1', { id: 'start-title', class: 'start-logo-heading' }, [
          h('img', { class: 'start-logo', src: startLogoUrl, alt: 'Toss a bottle' }),
        ]),
        h(
          'p',
          { class: 'start-description' },
          'Iedereen heeft wel iets wat die vroeger graag had willen weten. Met deze website willen we die ervaringen en adviezen verzamelen en met elkaar delen. Zo kan je misschien iets leren uit het verhaal van iemand anders.',
        ),
        h(
          'p',
          { class: 'start-description' },
          'Wat zou jij tegen je jongere zelf willen zeggen? Schrijf je advies op, stop die in een fles en gooi ze in de oceaan. Vaar daarna met je bootje rond en ontdek de boodschappen van anderen!',
        ),
        h('button', {
          class: 'start-button',
          type: 'button',
          onClick: actions.start,
        }, 'START '),
      ]),
      renderBranding(),
    ]))
  }

  if (state.choiceVisible) {
    overlays.push(h('div', {
      class: 'start-overlay choice-overlay',
      role: 'region',
      'aria-labelledby': 'choice-title',
      'aria-describedby': 'choice-description',
    }, [
      h('div', { class: 'choice-content' }, [
        h('h2', { id: 'choice-title', class: 'choice-title' }, 'Kies jouw pad'),
        h('p', {
          id: 'choice-description',
          class: 'choice-description',
        }, 'Stuur een boodschap de oceaan in of ontdek wat anderen hebben achtergelaten.'),
        h('div', { class: 'choice-grid' }, [
          h('div', {
            class: 'choice-card',
            role: 'button',
            tabindex: 0,
            onClick: actions.writeAdvice,
            onKeydown: (event) => actions.handleChoiceKeydown(event, actions.writeAdvice),
          }, [
            h('img', { class: 'choice-card-image', src: featherWhiteUrl, alt: '' }),
            h('h1', 'Advies schrijven'),
            h('p', 'Heb je zelf advies of levensles om te delen? Schrijf een boodschap, stop die in een fles en stuur ze de oceaan in, zodat iemand anders ze kan vinden.'),
          ]),
          h('div', {
            class: 'choice-card',
            role: 'button',
            tabindex: 0,
            onClick: actions.startSailing,
            onKeydown: (event) => actions.handleChoiceKeydown(event, actions.startSailing),
          }, [
            h('img', { class: 'choice-card-image', src: boatWhiteUrl, alt: '' }),
            h('h1', 'Varen'),
            h('p', 'Verken een rustige oceaan vol boodschappen die wachten om ontdekt te worden. Vaar tussen de drijvende flessen en lees welk advies anderen aan hun jongere zelf zouden geven.'),
          ]),
        ]),
      ]),
      renderBranding(),
    ]))
  }

  if (state.adviceVisible) {
    overlays.push(h(AdviceForm, {
      onBack: actions.returnToChoices,
      onSubmitted: actions.finishWritingAdvice,
    }))
  }

  if (!state.introVisible && !state.choiceVisible && !state.adviceVisible) {
    overlays.push(h(
      'p',
      { class: 'scene-controls-hint' },
      'Bestuur met ZQSD of de pijltjestoetsen. Vaar dicht langs een fles en druk op Spatie om ze te openen.',
    ))
  }

  if (state.nearbyAdvice) {
    overlays.push(h('div', {
      class: 'bottle-open-overlay',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'bottle-open-title',
    }, [
      h('article', { class: 'bottle-open-card' }, [
        h('button', {
          class: 'advice-back',
          type: 'button',
          onClick: actions.closeNearbyAdvice,
        }, [
          h('span', { 'aria-hidden': 'true' }, '←'),
          'Terug',
        ]),
        h('h2', { id: 'bottle-open-title' }, 'Je hebt een flesje gevonden'),
        h('div', { class: 'bottle-message-actions' }, [
          h('button', {
            class: 'start-button',
            type: 'button',
            onClick: actions.openNearbyAdvice,
          }, 'Openen'),
        ]),
      ]),
    ]))
  }

  if (state.selectedAdvice) {
    overlays.push(h('div', {
      class: 'bottle-paper-overlay',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Boodschap op papier',
    }, [
      h('article', { class: 'bottle-paper-card' }, [
        h('div', {
          class: 'bottle-paper',
          'aria-label': 'De boodschap op papier',
        }, [
          h('img', { src: paperUrl, alt: '', class: 'bottle-paper-image' }),
          !state.adviceReading
            ? h('div', { class: 'bottle-paper-actions' }, [
              h('button', {
                class: 'bottle-paper-action',
                type: 'button',
                onClick: actions.readAdvice,
              }, 'Lezen'),
              h('button', {
                class: 'bottle-paper-action',
                type: 'button',
                onClick: actions.closeSelectedAdvice,
              }, 'Sluiten'),
            ])
            : null,
          h('div', { class: 'bottle-paper-content' }, [
            h('p', { class: 'bottle-paper-name' }, state.selectedAdvice.username),
            h('p', { class: 'bottle-paper-text' }, state.selectedAdvice.text),
          ]),
          state.adviceReading
            ? h('div', {
              class: 'bottle-reading-overlay',
              role: 'group',
              'aria-label': 'Boodschap in leesmodus',
            }, [
              h('button', {
                class: 'advice-back',
                type: 'button',
                onClick: actions.stopReading,
              }, [
                h('span', { 'aria-hidden': 'true' }, '←'),
                'Terug',
              ]),
              h('h3', { class: 'bottle-reading-title' }, state.selectedAdvice.username),
              h('p', { class: 'bottle-reading-text' }, state.selectedAdvice.text),
            ])
            : null,
        ]),
      ]),
    ]))
  }

  if (state.adviceNotice && !state.adviceVisible) {
    overlays.push(h('p', {
      class: 'advice-success-notice',
      role: 'status',
      'aria-live': 'polite',
    }, state.adviceNotice))
  }

  if (state.oceanMessageError) {
    overlays.push(h('p', { class: 'scene-error', role: 'alert' }, state.oceanMessageError))
  }

  if (state.errorMessage) {
    overlays.push(h('p', { class: 'scene-error', role: 'alert' }, state.errorMessage))
  }

  return overlays
}
