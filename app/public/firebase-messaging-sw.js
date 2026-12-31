// Push в фоне. Конфигурация передаётся при регистрации: /firebase-messaging-sw.js?config=…
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js')
firebase.initializeApp(JSON.parse(new URL(location).searchParams.get('config')))
firebase.messaging()
