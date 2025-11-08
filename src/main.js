// main.js — Application entry point
import { createApp } from 'vue'           // Vue 3 core
import App from './App.vue'                // Root component

// Splide carousel styles (required for arrows/pagination)
import '@splidejs/splide/dist/css/splide.min.css'

// Tailwind v4 entry point — zero-config, all styles via @import
import './assets/tailwind.css'

// Mount Vue app to #app in index.html
createApp(App).mount('#app')
