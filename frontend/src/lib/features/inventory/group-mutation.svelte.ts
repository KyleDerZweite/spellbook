import type { SubmitFunction } from '$app/forms';

/** Reactive state shell shared by game adapters for group mutation dialogs. */
export class GroupMutationHandle {
	pending = $state(false);
	error = $state('');
	submit: SubmitFunction = () => {};
}
