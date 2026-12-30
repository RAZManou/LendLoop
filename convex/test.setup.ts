/// <reference types="vite/client" />
// Lets convex-test load the function modules from tests outside convex/.
// Files with more than one dot (like this one) are not deployed by Convex.
export const modules = import.meta.glob("./**/*.*s");
