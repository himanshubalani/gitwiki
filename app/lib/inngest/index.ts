import { inngest } from "./client";
import { indexRepo } from "./functions/indexRepo";

export { inngest };
export const functions = [indexRepo];