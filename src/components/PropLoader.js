import { defineComponent, h } from 'vue'
import BarrelLoader from './BarrelLoader.js'
import BuoyLoader from './BuoyLoader.js'
import IslandLoader from './IslandLoader.js'
import ShipLoader from './ShipLoader.js'

const PROP_LOADERS = [
  { component: IslandLoader, modelName: 'islands' },
  { component: ShipLoader, modelName: 'ships' },
  { component: BuoyLoader, modelName: 'buoys' },
  { component: BarrelLoader, modelName: 'barrels' },
]

export default defineComponent({
  name: 'PropLoader',
  props: {
    runtime: {
      type: Object,
      required: true,
    },
  },
  emits: ['error'],
  setup(props, { emit }) {
    return () => PROP_LOADERS.map(({ component, modelName }) => h(component, {
      key: modelName,
      runtime: props.runtime,
      onError: (error) => emit('error', { modelName, error }),
    }))
  },
})
