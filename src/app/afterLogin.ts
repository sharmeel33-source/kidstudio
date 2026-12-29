/** Where to go after signing in. Only fixed pages of this app can be remembered. */
const KEY = 'kidstudio.after-login'
const REMEMBERED = ['/admin']

export function rememberPage(pathname: string) {
  if (REMEMBERED.includes(pathname)) sessionStorage.setItem(KEY, pathname)
}

export function pageAfterLogin(): string {
  const page = sessionStorage.getItem(KEY)
  return page && REMEMBERED.includes(page) ? page : '/'
}
