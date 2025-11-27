'use client'

import { AuthPanel } from '../../components/auth/auth-panel'

const LoginPage = () => {
  return (
    <main className="flex min-h-screen items-center justify-center app-bg px-4 py-12">
      <AuthPanel initialMode="signIn" />
    </main>
  )
}

export default LoginPage