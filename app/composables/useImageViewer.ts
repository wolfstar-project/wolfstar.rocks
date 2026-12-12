import type { InjectionKey } from "vue";

/** A picture the reader can open at full size. */
export interface ViewableImage {
	src: string;
	alt?: string;
}

type OpenImage = (image: ViewableImage) => void;

const ImageViewerKey: InjectionKey<OpenImage> = Symbol("image-viewer");

/**
 * Makes the pictures below this component open at full size. The viewer
 * itself is drawn by whoever provides it (`DashboardImageViewer`).
 */
export function provideImageViewer(open: OpenImage): void {
	provide(ImageViewerKey, open);
}

/**
 * The function that opens a picture at full size, or `undefined` where no
 * viewer is provided: a picture there is just a picture, not a button.
 */
export function useImageViewer(): OpenImage | undefined {
	return inject(ImageViewerKey, undefined);
}
