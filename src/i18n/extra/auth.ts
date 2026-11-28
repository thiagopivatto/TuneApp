import { defineText } from './defineText';

/** Textos do login/cadastro (modal de 1 clique) e dos avisos de autenticacao. */
export default defineText({
  en: {
    authOneClickHint: 'One click and you are in — no password needed.',
    authContinueGoogle: 'Continue with Google',
    authContinueDiscord: 'Continue with Discord',
    authContinueSpotify: 'Continue with Spotify',
    authPlayNowGuest: 'Play now as {name}',
    authGuestNickLabel: 'Your nickname',
    authOrEmail: 'or use your e-mail',
    authUseEmailBtn: 'Sign up / sign in with e-mail',
    authHideEmailBtn: 'Hide e-mail form',
    authConfirmEmailSent:
      'Account created! We sent a confirmation link to your e-mail. Click it, then come back and sign in.',
    authSocialFailed: 'Sign-in with {provider} failed: {reason}',
    authSocialReturnError: 'Could not finish the sign-in: {reason}',
  },
  pt: {
    authOneClickHint: 'Um clique e você já está dentro — sem senha.',
    authContinueGoogle: 'Continuar com Google',
    authContinueDiscord: 'Continuar com Discord',
    authContinueSpotify: 'Continuar com Spotify',
    authPlayNowGuest: 'Jogar agora como {name}',
    authGuestNickLabel: 'Seu apelido',
    authOrEmail: 'ou use seu e-mail',
    authUseEmailBtn: 'Criar conta / entrar com e-mail',
    authHideEmailBtn: 'Esconder formulário de e-mail',
    authConfirmEmailSent:
      'Conta criada! Enviamos um link de confirmação para o seu e-mail. Clique nele e depois volte e entre.',
    authSocialFailed: 'Falha ao entrar com {provider}: {reason}',
    authSocialReturnError: 'Não foi possível concluir o login: {reason}',
  },
  es: {
    authOneClickHint: 'Un clic y ya estás dentro — sin contraseña.',
    authContinueGoogle: 'Continuar con Google',
    authContinueDiscord: 'Continuar con Discord',
    authContinueSpotify: 'Continuar con Spotify',
    authPlayNowGuest: 'Jugar ahora como {name}',
    authGuestNickLabel: 'Tu apodo',
    authOrEmail: 'o usa tu e-mail',
    authUseEmailBtn: 'Crear cuenta / entrar con e-mail',
    authHideEmailBtn: 'Ocultar formulario de e-mail',
    authConfirmEmailSent:
      '¡Cuenta creada! Enviamos un enlace de confirmación a tu e-mail. Haz clic y luego vuelve a entrar.',
    authSocialFailed: 'Error al entrar con {provider}: {reason}',
    authSocialReturnError: 'No se pudo completar el inicio de sesión: {reason}',
  },
});
