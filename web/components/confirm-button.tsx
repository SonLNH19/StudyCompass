"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

type Props = Omit<React.ComponentProps<typeof Button>, "onClick" | "title"> & {
  title: string;
  description: string;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
};

/** Nút cho thao tác không hoàn tác được: nêu rõ hậu quả rồi mới làm. */
export function ConfirmButton({ title, description, confirm, cancel, onConfirm, ...button }: Props) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button {...button} />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">{description}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{confirm}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
