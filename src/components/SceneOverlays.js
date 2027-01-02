import { h } from 'vue'
import AdviceForm from './AdviceForm.vue'
import BottleProximityHint from './BottleProximityHint.vue'
import HandwrittenText from './HandwrittenText.vue'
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
    h('label', {
      class: [
        'scene-volume-control',
        { 'scene-volume-control--menu': state.introVisible || state.choiceVisible },
      ],
    }, [
      h('span', { class: 'scene-volume-icon', 'aria-hidden': 'true' }, [
        h('svg', {
          viewBox: '0 0 24 24',
          fill: 'none',
          focusable: 'false',
          'aria-hidden': 'true',
        }, [
          h('path', {
            d: 'M4 10v4h4l5 4V6l-5 4H4z',
            stroke: 'currentColor',
            'stroke-width': '1.6',
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
          }),
          h('path', {
            d: 'M16 9a5 5 0 0 1 0 6M18.5 6.5a9 9 0 0 1 0 11',
            stroke: 'currentColor',
            'stroke-width': '1.6',
            'stroke-linecap': 'round',
          }),
        ]),
      ]),
      h('input', {
        class: 'scene-volume-slider',
        type: 'range',
        min: 0,
        max: 1,
        step: 0.01,
        value: state.volume,
        'aria-label': 'Volume',
        onInput: (event) => actions.setVolume(Number(event.target.value)),
      }),
      h('output', {
        class: 'scene-volume-value',
        'aria-live': 'off',
      }, `${Math.round(state.volume * 100)}`),
    ]),
  ]

  if (state.introVisible) {
    overlays.push(h('div', {
      class: 'start-overlay',
      role: 'region',
      'aria-labelledby': 'start-title',
    }, [
      h('main', { class: 'start-homepage' }, [
        h('h1', { id: 'start-title', class: 'start-logo-heading' }, [
          h('img', { class: 'start-logo', src: startLogoUrl, alt: 'Toss a bottle' }),
        ]),
        h('p', { class: 'start-description' },
          'Verken de oceaan, ontdek adviezen van anderen en deel wat jij je jongere zelf zou willen meegeven.'),
        h('button', {
          class: 'start-prompt',
          type: 'button',
          onClick: actions.start,
          'aria-label': 'Start de ervaring met Spatie',
        }, [
          h('span', 'DRUK OP'),
          h('kbd', 'SPATIE'),
          h('span', 'OM TE STARTEN'),
        ]),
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
      h('main', { class: 'choice-content' }, [
        h('img', { class: 'choice-logo', src: startLogoUrl, alt: 'Toss a bottle' }),
        h('h1', { id: 'choice-title', class: 'choice-title' }, 'Kies jouw pad'),
        h('p', {
          id: 'choice-description',
          class: 'choice-description',
        }, 'Stuur een boodschap de oceaan in of ontdek wat anderen hebben achtergelaten.'),
        h('div', { class: 'choice-grid' }, [
          h('section', { class: 'choice-option' }, [
            h('img', { class: 'choice-card-image', src: featherWhiteUrl, alt: '' }),
            h('h2', 'Schrijf een advies'),
            h('p', 'Heb je een verhaal of les om te delen? Schrijf een boodschap, stop die in een fles en stuur ze de zee op.'),
            h('button', {
              class: 'choice-action',
              type: 'button',
              'aria-label': 'Ga naar advies schrijven',
              onClick: actions.writeAdvice,
            }, [
              h('span', 'GA'),
              h('span', { 'aria-hidden': 'true' }, '→'),
            ]),
          ]),
          h('section', { class: 'choice-option' }, [
            h('img', { class: 'choice-card-image', src: boatWhiteUrl, alt: '' }),
            h('h2', 'Zet koers'),
            h('p', 'Verken een rustige oceaan vol boodschappen die wachten om ontdekt te worden. Vaar tussen flessen en lees welk advies anderen aan hun jongere zelf zouden meegeven.'),
            h('button', {
              class: 'choice-action',
              type: 'button',
              'aria-label': 'Ga varen',
              onClick: actions.startSailing,
            }, [
              h('span', 'GA'),
              h('span', { 'aria-hidden': 'true' }, '→'),
            ]),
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
      'vaar met ZQSD en gebruik de muis om rond te kijken',
    ))
    overlays.push(h('button', {
      class: 'scene-advice-button',
      type: 'button',
      'aria-label': 'Schrijf een advies',
      disabled: Boolean(state.selectedAdvice) || state.adviceReading,
      onClick: actions.writeAdvice,
    }, 'Schrijf een advies'))
  }

  overlays.push(h(BottleProximityHint, {
    visible: Boolean(state.nearbyAdviceCandidate),
  }))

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
                onClick: actions.closeSelectedAdvice,
              }, [
                h('span', { 'aria-hidden': 'true' }, '←'),
                'Sluiten',
              ]),
              h('button', {
                class: 'bottle-paper-action',
                type: 'button',
                onClick: actions.readAdvice,
              }, [
                'Lezen',
                h('span', { 'aria-hidden': 'true' }, '→'),
              ]),
            ])
            : null,
          h('div', { class: 'bottle-paper-content' }, [
            h('p', { class: 'bottle-paper-name' }, state.selectedAdvice.username),
            h(HandwrittenText, {
              class: 'bottle-paper-text',
              text: state.selectedAdvice.text,
            }),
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
              h(HandwrittenText, {
                class: 'bottle-reading-text',
                text: state.selectedAdvice.text,
              }),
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
