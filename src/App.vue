<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ThreeScene from './components/ThreeScene.js'
import AdminLogin from './components/AdminLogin.vue'
import AdminMessages from './components/AdminMessages.vue'

const path = ref(window.location.pathname)

const showAdminLogin = computed(() => path.value === '/admin-login')
const showAdminMessages = computed(() => path.value === '/admin/messages')

function syncPath() {
  path.value = window.location.pathname
}

function navigate(route) {
  window.history.pushState({}, '', route)
  syncPath()
}

onMounted(() => window.addEventListener('popstate', syncPath))
onBeforeUnmount(() => window.removeEventListener('popstate', syncPath))
</script>

<template>
  <AdminLogin v-if="showAdminLogin" @navigate="navigate" />
  <AdminMessages v-else-if="showAdminMessages" @navigate="navigate" />
  <ThreeScene v-else />
</template>
