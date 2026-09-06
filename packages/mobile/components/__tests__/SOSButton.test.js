import React from 'react';
import { AccessibilityInfo, Alert, AppState, Linking, StyleSheet } from 'react-native';
import { act, cleanup, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { SOSButton } from '../SOSButton';

const mockMutate = jest.fn();
const mockPlay = jest.fn();
const mockHaptic = jest.fn().mockResolvedValue(undefined);
let mockPending = false;
let mockBlur;
jest.mock('../../api/hooks/useActivity', () => ({
  useTriggerSos: () => ({ mutate: mockMutate, isPending: mockPending }),
}));
jest.mock('../Toast', () => ({ showToast: jest.fn() }));
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
  createAudioPlayer: () => ({
    play: mockPlay, seekTo: jest.fn().mockResolvedValue(undefined), release: jest.fn(),
  }),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: (...args) => mockHaptic(...args), ImpactFeedbackStyle: { Heavy: 'heavy' },
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (callback) => require('react').useEffect(() => {
    mockBlur = callback();
    return mockBlur;
  }, [callback]),
}));

const contacts = [{ relation: 'son', phone: '+77010000000' }];
let onAppState;
const touch = () => ({
  persist: jest.fn(), currentTarget: 1,
  nativeEvent: { target: 1, pageX: 100, pageY: 100, locationX: 20, locationY: 20, touches: [{}] },
});
const advance = (ms) => act(() => jest.advanceTimersByTime(ms));
const button = () => screen.getByTestId('sos-hold-button');
const start = () => fireEvent(button(), 'responderGrant', touch());
const release = () => fireEvent(button(), 'responderRelease', touch());
const progressWidth = () => parseFloat(StyleSheet.flatten(screen.getByTestId('sos-hold-progress').props.style).width);
const expectNoAction = () => {
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockMutate).not.toHaveBeenCalled();
  expect(Linking.openURL).not.toHaveBeenCalled();
  expect(mockPlay).not.toHaveBeenCalled();
  expect(mockHaptic).not.toHaveBeenCalled();
};
async function mount() {
  const result = render(<SOSButton contacts={contacts} patientId="patient-demo" />);
  await act(async () => {});
  return result;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockPending = false;
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, handler) => {
    onAppState = handler;
    return { remove: jest.fn() };
  });
});
afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('a single tap has no alarm, call, dialog or mutation', async () => {
  await mount();
  await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(button());
  advance(4000);
  expectNoAction();
  expect(progressWidth()).toBe(0);
});

test('progress fills during a hold; release at 2999ms cancels and the next hold starts fresh', async () => {
  await mount();
  start();
  advance(1500);
  expect(progressWidth()).toBeGreaterThan(40);
  expect(progressWidth()).toBeLessThan(60);
  expectNoAction();
  advance(1499);
  release();
  advance(4000);
  expectNoAction();
  expect(progressWidth()).toBe(0);
  start();
  advance(2999);
  expectNoAction();
  advance(1);
  expect(Alert.alert).toHaveBeenCalledTimes(1);
});

test('three seconds opens the existing confirmation exactly once; only confirmation sends SOS', async () => {
  await mount();
  start();
  advance(3000);
  expect(Alert.alert).toHaveBeenCalledTimes(1);
  expect(mockPlay).toHaveBeenCalledTimes(1);
  expect(mockMutate).not.toHaveBeenCalled();
  advance(6000);
  release();
  expect(Alert.alert).toHaveBeenCalledTimes(1);
  const confirm = Alert.alert.mock.calls[0][2].find((action) => action.style === 'destructive');
  await act(async () => confirm.onPress());
  expect(Linking.openURL).toHaveBeenCalledWith('tel:+77010000000');
  expect(mockMutate).toHaveBeenCalledTimes(1);
  expect(mockMutate).toHaveBeenCalledWith('patient-demo', expect.any(Object));
});

test.each(['background', 'blur', 'terminate', 'unmount'])('%s cancels an unfinished hold', async (reason) => {
  const result = await mount();
  start();
  advance(1500);
  act(() => {
    if (reason === 'background') onAppState('background');
    if (reason === 'blur') mockBlur();
    if (reason === 'terminate') fireEvent(button(), 'responderTerminate', touch());
    if (reason === 'unmount') result.unmount();
  });
  advance(5000);
  expectNoAction();
});

test('motor-accessible alternative opens confirmation without sending SOS or playing an alarm', async () => {
  await mount();
  fireEvent.press(screen.getByText('sos.cannot_hold'));
  expect(Alert.alert).toHaveBeenCalledTimes(1);
  expect(mockMutate).not.toHaveBeenCalled();
  expect(mockPlay).not.toHaveBeenCalled();
  expect(Alert.alert.mock.calls[0][2]).toEqual(expect.arrayContaining([
    expect.objectContaining({ style: 'cancel' }),
  ]));
});

test('screen reader activation opens confirmation without requiring a hold', async () => {
  AccessibilityInfo.isScreenReaderEnabled.mockResolvedValue(true);
  await mount();
  await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(button());
  expect(Alert.alert).toHaveBeenCalledTimes(1);
  expect(mockMutate).not.toHaveBeenCalled();
  expect(mockPlay).not.toHaveBeenCalled();
});

test('pending SOS disables both controls', async () => {
  mockPending = true;
  await mount();
  expect(button()).toBeDisabled();
  expect(screen.getByRole('button', { name: 'sos.cannot_hold' })).toBeDisabled();
});
