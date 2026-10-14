import { create } from 'zustand';

type TRecordSheetState = { open: boolean };

export const useRecordSheet = create<TRecordSheetState>()((): TRecordSheetState => ({ open: false }));

export const openRecordSheet = (): void => useRecordSheet.setState({ open: true });

export const closeRecordSheet = (): void => useRecordSheet.setState({ open: false });
