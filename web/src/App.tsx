import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AppHeader from './components/AppHeader.tsx'
import AuthGate from './components/AuthGate.tsx'
import CataloguePage from './components/CataloguePage.tsx'
import HikersPage from './components/HikersPage.tsx'

function App() {
  return (
    <BrowserRouter>
      <AuthGate>
        {({ email, canEdit, notEditor, signOut }) => (
          <>
            <AppHeader email={email} canEdit={canEdit} onSignOut={signOut} />
            <Routes>
              <Route path="/" element={<CataloguePage canEdit={canEdit} notEditor={notEditor} />} />
              <Route path="/randonneurs" element={<HikersPage email={email} canEdit={canEdit} notEditor={notEditor} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </>
        )}
      </AuthGate>
    </BrowserRouter>
  )
}

export default App
