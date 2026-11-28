// Componentes-stub dos filhos pesados do App (grupo g6). Cada stub registra as ultimas props
// recebidas em `appProbe.props`, permitindo que os testes acionem callbacks diretamente.
import type { ComponentType } from 'react';

type Props = Record<string, unknown>;

export const appProbe: {
  props: Record<string, Props | undefined>;
  renders: Record<string, number>;
  auth: unknown;
} = { props: {}, renders: {}, auth: null };

export function resetAppProbe(): void {
  appProbe.props = {};
  appProbe.renders = {};
  appProbe.auth = null;
}

function makeStub(name: string): ComponentType<Props> {
  const Stub = (props: Props) => {
    appProbe.props[name] = props;
    appProbe.renders[name] = (appProbe.renders[name] ?? 0) + 1;
    return <div data-testid={`stub-${name}`} />;
  };
  Stub.displayName = `Stub(${name})`;
  return Stub;
}

export const HomeStub = makeStub('Home');
export const GameStub = makeStub('Game');
export const GameOverStub = makeStub('GameOver');
export const BackgroundStub = makeStub('Background');
export const AuthModalStub = makeStub('AuthModal');
export const OnlineLobbyStub = makeStub('OnlineLobby');
export const OnlineGameStub = makeStub('OnlineGame');
export const ProfileStub = makeStub('Profile');
export const HistoryStub = makeStub('History');
export const StatsStub = makeStub('Stats');
