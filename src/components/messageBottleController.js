import { shallowRef } from 'vue'
import { API_BASE_URL } from '../api.js'

const MAX_VISIBLE_BOTTLES = 40
console.log('MAX_VISIBLE_BOTTLES', MAX_VISIBLE_BOTTLES)
const READ_BOTTLE_IDS_KEY = 'readBottleMessageIds'

export function createMessageBottleController(runtime) {
  const approvedMessages = shallowRef([])
  const error = shallowRef('')

  function getReadIds() {
    try {
      const storedIds = JSON.parse(localStorage.getItem(READ_BOTTLE_IDS_KEY) || '[]')
      return Array.isArray(storedIds)
        ? [...new Set(storedIds.filter((id) => typeof id === 'string' && id))]
        : []
    } catch {
      return []
    }
  }

  async function load(waitForBottleSink = Promise.resolve()) {
    error.value = ''

    try {
      const readIds = getReadIds()
      const hasReadIds = readIds.length >= 3
      const query = hasReadIds
        ? `?exclude=${encodeURIComponent(readIds.join(','))}`
        : ''
      const response = await fetch(`${API_BASE_URL}/api/v1/messages${query}`, {
        headers: { Accept: 'application/json' },
      })
      const result = await response.json().catch(() => null)
      if (hasReadIds) localStorage.removeItem(READ_BOTTLE_IDS_KEY)

      if (!response.ok) {
        throw new Error(result?.message || 'Adviezen konden niet worden geladen.')
      }

      const messages = Array.isArray(result?.data)
        ? result.data
        : Array.isArray(result)
          ? result
          : null
      if (!messages) {
        throw new Error('De ontvangen adviezen hebben een ongeldig formaat.')
      }

      await waitForBottleSink

      const readIdSet = new Set(readIds)
      approvedMessages.value = messages
        .filter((message) =>
          message?.status === 'approved'
          && typeof (message.text || message.message) === 'string'
          && (message.text || message.message).trim()
          && !readIdSet.has(message._id || message.id),
        )
        .slice(0, MAX_VISIBLE_BOTTLES)
    } catch (requestError) {
      error.value = requestError instanceof Error
        ? requestError.message
        : 'Adviezen konden niet worden geladen.'
    }
  }

  function storeReadId(id) {
    if (typeof id !== 'string' || !id) return Promise.resolve()

    const readIds = getReadIds()
    if (readIds.includes(id)) return Promise.resolve()

    readIds.push(id)
    localStorage.setItem(READ_BOTTLE_IDS_KEY, JSON.stringify(readIds))
    const bottleSink = runtime.sinkBottle.value?.(id) ?? Promise.resolve()

    if (readIds.length >= 3) void load(bottleSink)
    return bottleSink
  }

  return { approvedMessages, error, load, storeReadId }
}
