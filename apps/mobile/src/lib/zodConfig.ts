import { z } from 'zod';

const WEB = 'web';

if (process.env.EXPO_OS === WEB) z.config({ jitless: true });
