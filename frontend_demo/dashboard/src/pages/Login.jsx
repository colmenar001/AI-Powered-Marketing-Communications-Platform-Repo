import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import BrandMark from '../components/BrandMark';
import { api, USE_MOCK } from '../api';
import { useAuth } from '../auth';
import { brand, fonts } from '../theme';

export default function Login() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState('password');
  const [email, setEmail] = useState('faculty@gannon.edu');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submitPassword = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const r = await api.login(email.trim(), password);
      setPending(r.pendingToken); setStep('code');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const submitCode = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const r = await api.verify2fa(code.trim(), email.trim(), pending);
      signIn(r.token, r.user);
      navigate('/');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.1fr 1fr' } }}>
      <Box sx={{ bgcolor: brand.maroon, color: '#fff', p: { xs: 3, md: 6 }, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 4 }}>
        <BrandMark size="lg" />
        <Box sx={{ maxWidth: 520 }}>
          <Typography sx={{ fontFamily: fonts.heading, fontWeight: 400, textTransform: 'uppercase', fontSize: { xs: 34, md: 52 }, lineHeight: 1 }}>
            Turn your work into
          </Typography>
          <Typography sx={{ fontFamily: fonts.heading, fontWeight: 700, textTransform: 'uppercase', color: brand.gold, fontSize: { xs: 40, md: 64 }, lineHeight: 1, mb: 2.5 }}>
            CIS News.
          </Typography>
          <Typography sx={{ opacity: 0.9, fontSize: 16, maxWidth: '46ch' }}>
            Upload a research paper, flyer, or announcement. The system writes a website article, checks every date and name against your document, and publishes it to the CIS News website.
          </Typography>
        </Box>
        <Typography sx={{ opacity: 0.75, fontSize: 13, fontFamily: fonts.heading, textTransform: 'uppercase', letterSpacing: '0.04em' }}>For CIS faculty and staff only</Typography>
      </Box>

      <Box sx={{ display: 'grid', placeItems: 'center', p: { xs: 2, md: 4 }, bgcolor: brand.band }}>
        <Paper sx={{ p: { xs: 3, sm: 4 }, width: '100%', maxWidth: 420 }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
            <LockOutlinedIcon color="primary" fontSize="small" />
            <Typography variant="overline" color="primary">{step === 'password' ? 'Step 1 of 2' : 'Step 2 of 2'}</Typography>
          </Stack>
          <Typography variant="h5" sx={{ mb: 2 }}>{step === 'password' ? 'Sign in' : 'Two-factor code'}</Typography>

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          {step === 'password' ? (
            <Stack component="form" spacing={2} onSubmit={submitPassword}>
              <TextField id="email" label="Gannon email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required fullWidth />
              <TextField id="password" label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required fullWidth />
              <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? 'Checking…' : 'Continue'}</Button>
            </Stack>
          ) : (
            <Stack component="form" spacing={2} onSubmit={submitCode}>
              <Typography color="text.secondary" fontSize={14}>Open your authenticator app and enter the 6-digit code for CIS Content Studio.</Typography>
              <TextField
                id="code" label="6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputProps={{ inputMode: 'numeric', style: { fontFamily: fonts.mono, fontSize: 22, letterSpacing: '0.4em' } }}
                autoComplete="one-time-code" required fullWidth autoFocus
              />
              <Button type="submit" variant="contained" size="large" disabled={busy || code.length !== 6}>{busy ? 'Verifying…' : 'Verify and sign in'}</Button>
              <Button onClick={() => { setStep('password'); setCode(''); setError(''); }}>Back</Button>
            </Stack>
          )}

          {!USE_MOCK && (
            <Typography fontSize={12} color="text.secondary" sx={{ mt: 3 }}>
              Demo accounts: faculty@gannon.edu and approver@gannon.edu. Passwords and 2FA setup keys are in the backend README.
            </Typography>
          )}
          {USE_MOCK && (
            <Box sx={{ mt: 3, p: 1.5, borderRadius: 1, bgcolor: brand.page, border: `1px dashed ${brand.line}` }}>
              <Typography fontSize={12} fontWeight={700}>Demo accounts (mock data)</Typography>
              <Typography fontSize={12} color="text.secondary">
                faculty@gannon.edu or approver@gannon.edu, any password, any 6-digit code.
              </Typography>
            </Box>
          )}
        </Paper>
      </Box>
    </Box>
  );
}
