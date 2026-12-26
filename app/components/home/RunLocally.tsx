"use client";

import { useEffect, useState } from "react";
import { firstPassword, startCommand, staticChoices, defaultChoices, type Choices } from "../../lib/quickStart";
import CommandSnippet from "../CommandSnippet";

/** The command that starts DocumentDB. It works as it is copied, with a password made in this browser. */
export default function RunLocally() {
  // Null until the page has loaded, and for good without JavaScript: then the command has placeholders
  const [choices, setChoices] = useState<Choices | null>(null);
  useEffect(() => {
    setChoices({ ...defaultChoices, password: firstPassword(), terminal: /Win/.test(navigator.platform) ? "powershell" : "sh" });
  }, []);
  return <CommandSnippet command={startCommand(choices ?? staticChoices).text} label="the command that starts DocumentDB" prominent />;
}
