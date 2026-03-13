"use client";

import { Message } from "ai";
import { cn } from "@/lib/utils";
import { User, Bot, Loader2 } from "lucide-react";
import { MarkdownRenderer } from "./MarkdownRenderer";

type OpLabel = "created" | "edited" | "deleted" | "renamed" | "viewed";

function getOpLabel(toolName: string, command: string): { label: OpLabel; modifies: boolean } {
  if (toolName === "file_manager") {
    if (command === "delete") return { label: "deleted", modifies: true };
    if (command === "rename") return { label: "renamed", modifies: true };
  }
  if (command === "create") return { label: "created", modifies: true };
  if (command === "view")   return { label: "viewed",  modifies: false };
  return { label: "edited", modifies: true };
}

const labelColors: Record<OpLabel, string> = {
  created: "text-emerald-600",
  edited:  "text-blue-600",
  deleted: "text-red-600",
  renamed: "text-amber-600",
  viewed:  "text-neutral-400",
};

interface FilesModifiedSummaryProps {
  parts: NonNullable<Message["parts"]>;
}

function FilesModifiedSummary({ parts }: FilesModifiedSummaryProps) {
  const ops: { label: OpLabel; path: string }[] = [];

  for (const part of parts) {
    if (part.type !== "tool-invocation") continue;
    const tool = part.toolInvocation;
    if (tool.state !== "result") continue;
    const command = tool.args?.command ?? "";
    const path = tool.args?.path ?? "";
    const { label, modifies } = getOpLabel(tool.toolName, command);
    if (modifies && path) ops.push({ label, path });
  }

  if (ops.length === 0) return null;

  const grouped = ops.reduce<Partial<Record<OpLabel, string[]>>>((acc, { label, path }) => {
    if (!acc[label]) acc[label] = [];
    acc[label]!.push(path);
    return acc;
  }, {});

  return (
    <div className="border-t border-neutral-100 mt-3 pt-3 text-xs font-mono">
      <span className="text-neutral-500 font-sans font-medium">Files modified</span>
      <div className="mt-1.5 space-y-0.5">
        {(Object.entries(grouped) as [OpLabel, string[]][]).map(([label, paths]) =>
          paths.map((path, i) => (
            <div key={`${label}-${i}`} className="flex items-center gap-2">
              <span className={cn("font-medium", labelColors[label])}>{label}</span>
              <span className="text-neutral-400">•</span>
              <span className="text-neutral-600">{path}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

interface MessageListProps {
  messages: Message[];
  isLoading?: boolean;
}

export function MessageList({ messages, isLoading }: MessageListProps) {
  if (messages.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-4 text-center">
        <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-50 mb-4 shadow-sm">
          <Bot className="h-7 w-7 text-blue-600" />
        </div>
        <p className="text-neutral-900 font-semibold text-lg mb-2">Start a conversation to generate React components</p>
        <p className="text-neutral-500 text-sm max-w-sm">I can help you create buttons, forms, cards, and more</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto px-4 py-6">
      <div className="space-y-6 max-w-4xl mx-auto w-full">
        {messages.map((message) => (
          <div
            key={message.id || message.content}
            className={cn(
              "flex gap-4",
              message.role === "user" ? "justify-end" : "justify-start"
            )}
          >
            {message.role === "assistant" && (
              <div className="flex-shrink-0">
                <div className="w-9 h-9 rounded-lg bg-white border border-neutral-200 shadow-sm flex items-center justify-center">
                  <Bot className="h-4.5 w-4.5 text-neutral-700" />
                </div>
              </div>
            )}
            
            <div className={cn(
              "flex flex-col gap-2 max-w-[85%]",
              message.role === "user" ? "items-end" : "items-start"
            )}>
              <div className={cn(
                "rounded-xl px-4 py-3",
                message.role === "user" 
                  ? "bg-blue-600 text-white shadow-sm" 
                  : "bg-white text-neutral-900 border border-neutral-200 shadow-sm"
              )}>
                <div className="text-sm">
                  {message.parts ? (
                    <>
                      {message.parts.map((part, partIndex) => {
                        switch (part.type) {
                          case "text":
                            return message.role === "user" ? (
                              <span key={partIndex} className="whitespace-pre-wrap">{part.text}</span>
                            ) : (
                              <MarkdownRenderer
                                key={partIndex}
                                content={part.text}
                                className="prose-sm"
                              />
                            );
                          case "reasoning":
                            return (
                              <div key={partIndex} className="mt-3 p-3 bg-white/50 rounded-md border border-neutral-200">
                                <span className="text-xs font-medium text-neutral-600 block mb-1">Reasoning</span>
                                <span className="text-sm text-neutral-700">{part.reasoning}</span>
                              </div>
                            );
                          case "tool-invocation": {
                            const tool = part.toolInvocation;
                            const command = tool.args?.command ?? "";
                            const filePath = tool.args?.path ?? "";
                            const { label } = getOpLabel(tool.toolName, command);
                            const isView = command === "view";

                            if (tool.state === "result") {
                              return (
                                <div key={partIndex} className="inline-flex items-center gap-2 mt-2 px-3 py-1.5 bg-neutral-50 rounded-lg text-xs font-mono border border-neutral-200">
                                  <div className={cn("w-2 h-2 rounded-full", isView ? "bg-neutral-300" : "bg-emerald-500")} />
                                  <span className={isView ? "text-neutral-400" : "text-neutral-700"}>{label}</span>
                                  {filePath && <>
                                    <span className="text-neutral-400">•</span>
                                    <span className={isView ? "text-neutral-400" : "text-neutral-600"}>{filePath}</span>
                                  </>}
                                </div>
                              );
                            }

                            return (
                              <div key={partIndex} className="inline-flex items-center gap-2 mt-2 px-3 py-1.5 bg-neutral-50 rounded-lg text-xs font-mono border border-neutral-200">
                                <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
                                <span className="text-neutral-700">{tool.toolName}</span>
                                {filePath && <>
                                  <span className="text-neutral-400">•</span>
                                  <span className="text-neutral-600">{filePath}</span>
                                </>}
                              </div>
                            );
                          }
                          case "source":
                            return (
                              <div key={partIndex} className="mt-2 text-xs text-neutral-500">
                                Source: {JSON.stringify(part.source)}
                              </div>
                            );
                          case "step-start":
                            return partIndex > 0 ? <hr key={partIndex} className="my-3 border-neutral-200" /> : null;
                          default:
                            return null;
                        }
                      })}
                      {message.role === "assistant" && (
                        <FilesModifiedSummary parts={message.parts ?? []} />
                      )}
                      {isLoading &&
                        message.role === "assistant" &&
                        messages.indexOf(message) === messages.length - 1 && (
                          <div className="flex items-center gap-2 mt-3 text-neutral-500">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span className="text-sm">Generating...</span>
                          </div>
                        )}
                    </>
                  ) : message.content ? (
                    message.role === "user" ? (
                      <span className="whitespace-pre-wrap">{message.content}</span>
                    ) : (
                      <MarkdownRenderer content={message.content} className="prose-sm" />
                    )
                  ) : isLoading &&
                    message.role === "assistant" &&
                    messages.indexOf(message) === messages.length - 1 ? (
                    <div className="flex items-center gap-2 text-neutral-500">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span className="text-sm">Generating...</span>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            
            {message.role === "user" && (
              <div className="flex-shrink-0">
                <div className="w-9 h-9 rounded-lg bg-blue-600 shadow-sm flex items-center justify-center">
                  <User className="h-4.5 w-4.5 text-white" />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}