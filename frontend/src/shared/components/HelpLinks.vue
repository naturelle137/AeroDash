<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <ul class="help-links">
    <li><RouterLink to="/help">User guide</RouterLink></li>
    <li><RouterLink to="/help#section-11">Notification reference</RouterLink></li>
    <li lang="de"><RouterLink to="/help?lang=de">Benutzerhandbuch</RouterLink></li>
    <li lang="de"><RouterLink to="/help?lang=de#section-11">Benachrichtigungsreferenz</RouterLink></li>
  </ul>
</template>

<style scoped>
.help-links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-5);
  margin: 0;
  padding: 0;
  list-style: none;
}
a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--color-primary);
}
</style>
