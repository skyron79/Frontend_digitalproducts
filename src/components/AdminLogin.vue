<script setup>
import { ref } from 'vue'
import { API_BASE_URL } from '../api.js'
import { setAdminSession } from '../adminSession.js'

const emit = defineEmits(['navigate'])
const username = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)
const rememberMe = ref(true)

async function login() {
  error.value = ''

  if (!username.value || !password.value) {
    error.value = 'Vul een gebruikersnaam en paswoord in.'
    return
  }

  loading.value = true

  try {
    const values = [
      ['username', username.value],
      ['password', password.value],
    ]
    const payload = Object.fromEntries(values)

    const response = await fetch(
      `${API_BASE_URL}/api/v1/admin/${encodeURIComponent(username.value)}`,
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    )

    const responseText = await response.text()
    let result = null

    try {
      result = responseText ? JSON.parse(responseText) : null
    } catch {
      result = null
    }

    if (!response.ok) {
      if (import.meta.env.DEV) {
        console.error('Admin login API error:', {
          status: response.status,
          statusText: response.statusText,
          body: result ?? responseText,
        })
      }

      throw new Error(
        result?.message || `Login mislukt (HTTP ${response.status} ${response.statusText}).`,
      )
    }

    const data = result?.data ?? result
    const token =
      data?.token ||
      data?.sessionToken ||
      data?.session_token ||
      data?.accessToken ||
      data?.access_token ||
      null

    setAdminSession({
      name: data?.name || data?.username || username.value,
      token,
      rememberMe: rememberMe.value,
      loggedInAt: new Date().toISOString(),
    })
    password.value = ''
    emit('navigate', '/admin/messages')
  } catch (requestError) {
    error.value =
      requestError instanceof Error
        ? requestError.message
        : 'De login is mislukt. Controleer je gegevens.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="min-h-screen bg-base-200 px-4 py-12">
    <section class="card mx-auto w-full max-w-md bg-base-100 shadow-xl">
      <form class="card-body gap-4" @submit.prevent="login">
        <div>
          <p class="text-sm font-semibold uppercase tracking-widest text-primary">Admin</p>
          <h1 class="mt-1 text-3xl font-bold">Inloggen</h1>
        </div>

        <div class="alert alert-error" role="alert" v-if="error">
          <span>{{ error }}</span>
        </div>

        <label class="form-control">
          <span class="label-text mb-2">Gebruikersnaam</span>
          <input
            v-model="username"
            class="input input-bordered w-full"
            type="text"
            autocomplete="username"
            required
          />
        </label>

        <label class="form-control">
          <span class="label-text mb-2">Paswoord</span>
          <input
            v-model="password"
            class="input input-bordered w-full"
            type="password"
            autocomplete="current-password"
            required
          />
        </label>

        <label class="label cursor-pointer justify-start gap-3 px-0">
          <input v-model="rememberMe" type="checkbox" class="checkbox checkbox-primary" />
          <span class="label-text">Onthoud mij</span>
        </label>

        <button class="btn btn-primary mt-2" type="submit" :disabled="loading">
          <span v-if="loading" class="loading loading-spinner"></span>
          {{ loading ? 'Bezig...' : 'Inloggen' }}
        </button>
      </form>
    </section>
  </main>
</template>
