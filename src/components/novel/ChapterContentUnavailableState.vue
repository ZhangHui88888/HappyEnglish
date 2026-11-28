<template>
  <div class="chapter-content-unavailable" role="alert">
    <i class="pi pi-wifi" aria-hidden="true" />
    <p class="chapter-content-unavailable__title">接口不可用</p>
    <p class="chapter-content-unavailable__hint">
      请将错误截图邮件发给作者
      <a
        href="mailto:harry.zhang592802@gmail.com?subject=HappyEnglish%20%E7%AB%A0%E8%8A%82%E6%8E%A5%E5%8F%A3%E9%94%99%E8%AF%AF"
      >harry.zhang592802@gmail.com</a>
    </p>
  </div>
</template>

<style scoped>
.chapter-content-unavailable {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 18rem;
  padding: 4rem 2rem;
  text-align: center;
}

.chapter-content-unavailable > i {
  font-size: 3rem;
  color: var(--color-danger);
  margin-bottom: 0.5rem;
}

.chapter-content-unavailable__title {
  margin: 0;
  color: var(--moon-opacity-90);
  font-size: 1.125rem;
  font-weight: 600;
}

.chapter-content-unavailable__hint {
  margin: 0;
  color: var(--moon-opacity-60);
  font-size: 0.875rem;
}

.chapter-content-unavailable__hint a {
  color: var(--tsukuyomi-300);
  overflow-wrap: anywhere;
}
</style>
