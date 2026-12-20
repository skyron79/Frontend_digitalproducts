<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ThreeScene from './components/ThreeScene.js'
import AdminLogin from './components/AdminLogin.vue'
import AdminMessages from './components/AdminMessages.vue'
import AdminAdmins from './components/AdminAdmins.vue'
import {
  startAdminInactivityMonitor,
  stopAdminInactivityMonitor,
} from './adminSession.js'

const path = ref(window.location.pathname)

const showAdminLogin = computed(() => path.value === '/admin-login')
const showAdminMessages = computed(() => path.value === '/admin/messages')
const showAdminAdmins = computed(() => path.value === '/admin/admins')

function syncPath() {
  path.value = window.location.pathname
}

function navigate(route) {
  window.history.pushState({}, '', route)
  syncPath()
}

watch(
  path,
  (currentPath) => {
    if (currentPath === '/admin/messages' || currentPath === '/admin/admins') {
      startAdminInactivityMonitor(() => navigate('/admin-login'))
    } else {
      stopAdminInactivityMonitor()
    }
  },
  { immediate: true },
)

onMounted(() => window.addEventListener('popstate', syncPath))
onBeforeUnmount(() => {
  window.removeEventListener('popstate', syncPath)
  stopAdminInactivityMonitor()
})
</script>

<template>
  <AdminLogin v-if="showAdminLogin" @navigate="navigate" />
  <AdminMessages v-else-if="showAdminMessages" @navigate="navigate" />
  <AdminAdmins v-else-if="showAdminAdmins" @navigate="navigate" />
  <ThreeScene v-else />
</template>
