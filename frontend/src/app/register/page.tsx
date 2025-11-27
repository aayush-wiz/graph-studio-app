'use client'

import { AuthPanel } from '../../components/auth/auth-panel'

const RegisterPage = () => {
  return (
    <main className="flex min-h-screen items-center justify-center app-bg px-4 py-12">
      <AuthPanel initialMode="signUp" />
    </main>
  )
}

export default RegisterPage