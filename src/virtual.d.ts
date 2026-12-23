declare module 'virtual:about' {
  type Component = import('../about.plugin').Component
  const about: { version: string; web: Component[]; linux: Component[]; android: Component[] }
  export default about
}
